import {createRenderer} from './gpu.js'
import {solarEvents,drawActivity} from './solar.js'
const tau=Math.PI*2
export function surface(w,h=w){
 const c=document.createElement('canvas')
 c.width=w;c.height=h
 return c.getContext('2d')
}
function pixels(image,width,scalar=false){
 const g=surface(width,width/2)
 g.drawImage(image,0,0,width,width/2)
 const bytes=g.getImageData(0,0,width,width/2).data
 bytes.width=width
 g.canvas.width=1
 if(scalar){
  const red=new Uint8Array(bytes.length/4)
  for(let i=0;i<red.length;i++)red[i]=bytes[4*i]
  red.width=width
  return red
 }
 return bytes
}
function asset(group,id,ext='webp'){
 return 'maps/'+(group?group+'/':'')+id+'.'+ext
}
export async function load(id){
 const img=new Image()
 img.src=id==='sky'?asset('',id,'jpg'):asset('preview',id)
 await img.decode()
 if(id==='sky')return img
 return pixels(img,img.width,id==='earth_nightmap'||id==='earth_clouds')
}
let venusTerrain=false,pendingImage,renderer,detailBody=-1,detailMap,revision=0
let loadedWidth=0,loadedLayer=0
const hasWeather=i=>i===0||i===2||i===5||i===6||i===7||i===8
export function accelerated(){return !!renderer&&detailBody>=0&&!detailMap&&!renderer.lost()}
export async function inspect(i,notify,terrain=false,target=8192){
 const generation=++revision
 pendingImage?.removeAttribute?.('src')
 pendingImage=null
 const same=i>=0&&i===detailBody&&terrain===venusTerrain
 if(same&&detailMap){notify(loadedWidth,0);return}
 const upgrade=same&&accelerated()
 if(!upgrade){
  renderer?.clear()
  detailBody=-1
  detailMap=null
  loadedWidth=loadedLayer=0
  for(let j=0;j<cache.length;j++)if(cache[j]?.n>300)cache[j]=null
 }
 if(i<0)return
 if(renderer===undefined){
  try{renderer=createRenderer()}catch{renderer=null}
 }
 const highMemory=(globalThis.navigator?.deviceMemory??8)>=8
 const gpu=renderer&&!renderer.lost()
 const limit=Math.min(target,gpu?renderer.maxSize:4096,highMemory?8192:4096)
 const weather=hasWeather(i)&&!terrain
 const full=limit>=8192
 const name=terrain?'venus_surface':i
 const baseWidth=i===7||i===8?2048:weather||!full?4096:8192
 const layers=i===3?[3,'earth_nightmap','earth_clouds']:[name]
 const folder=baseWidth===2048?'':weather||full?'detail':'medium'
 const extra=weather&&full
 if(upgrade&&loadedWidth===baseWidth&&!!loadedLayer===extra){
  notify(loadedWidth,loadedLayer)
  return
 }
 async function decode(url){
  const img=pendingImage=new Image()
  img.decoding='async'
  img.src=url
  await img.decode()
  if(generation!==revision)return null
  pendingImage=null
  return img
 }
 // Supply one layer at a time. Avoid holding three decoded Earth maps in
 // JavaScript while another full-size copy is uploaded to the GPU.
 async function prepare(useGPU){
  // For a gas giant only the scalar layer changes between quality levels.
  const reuse=useGPU&&upgrade&&weather&&baseWidth===loadedWidth
  const stage=useGPU?renderer.stage(reuse):null
  const cpu=[]
  const width=Math.min(baseWidth,useGPU?limit:4096)
  try{
   for(let j=reuse?1:0;j<layers.length;j++){
    const path=!useGPU&&baseWidth>4096?'medium':folder
    const img=await decode(asset(path,layers[j],path?'webp':'jpg'))
    if(!img||revision!==generation)return
    if(useGPU)stage.put(j,img)
    else cpu.push(pixels(img,width,j>0))
   }
   let layer=0
   if(extra&&useGPU){
    try{
     const img=await decode(asset('atmosphere',i))
     if(!img||revision!==generation)return
     stage.put(3,img)
     layer=img.width
    }catch(error){
     if(generation!==revision)return
     console.warn('Rozšířený detail není dostupný',error)
    }
   }
   if(useGPU)stage.commit()
   else{
    const [day,night,cloud]=cpu
    day.relief=reliefTile(terrain?10:i)
    detailMap=i===3?{day,night,cloud}:day
   }
   venusTerrain=terrain
   detailBody=i
   cache[i]=null
   loadedWidth=width
   loadedLayer=layer
   notify(width,layer)
  }finally{stage?.dispose()}
 }
 try{await prepare(gpu)}
 catch(error){
  if(generation!==revision)return
  if(!upgrade&&gpu){
   try{await prepare(false);return}catch(fallback){error=fallback}
  }
  if(generation!==revision)return
  console.warn('Detail textury se nepodařilo načíst',error)
  notify(loadedWidth,loadedLayer)
 }
}
const cache=[]
const sine=new Float32Array(4096)
for(let j=0;j<sine.length;j++)sine[j]=Math.sin(j*tau/sine.length)
const clamp=x=>Math.max(0,Math.min(1,x))
const tilts=[0,.01,0,-.21,.27,.078,-.32,-1.34,.31,0]
const elevation=[0,0,0,-.13,-.09,-.05,-.3,-.17,-.16,0]
// The Canvas fallback reuses a compact tile. Only the inspected surface
// needs one, and it can be sampled with the same weights as the albedo.
function reliefTile(body){
 const tile=new Float32Array(512*512)
 let state=6917+body*911
 const random=()=>((state=state*16807%2147483647)/2147483647)
 const rock=body===1||body===4||body===9||body===10
 const gas=body===2||body>=5&&!rock
 for(let y=0;y<512;y++){
  const band=gas?Math.sin(y*.35)*.008:0
  for(let x=0;x<512;x++){
   const j=y*512+x
   tile[j]=(random()-.5)*(gas?.035:body===0?.34:.145)+band
  }
 }
 if(gas){
  // Stretch small turbulent structures along latitude.
  const source=tile.slice()
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
   const yy=y+Math.round(3*Math.sin(x*Math.PI/64+y*.04)+Math.sin(x*Math.PI/16-y*.08))
   let sum=0
   for(let dx=-7;dx<=7;dx++)sum+=source[(yy&511)*512+((x+dx)&511)]
   tile[y*512+x]+=sum*.25
  }
 }
 if(rock){
  const count=body===1?950:body===9?520:body===4?345:115
  for(let i=0;i<count;i++){
   const x0=random()*512|0,y0=random()*512|0,r=1.6+random()**3*4.2
   const extent=Math.ceil(r*1.35)
   for(let y=-extent;y<=extent;y++)for(let x=-extent;x<=extent;x++){
    const d=Math.sqrt(x*x+y*y)/r
    if(d>1.35)continue
    const rim=Math.max(0,1-Math.abs(1.05-d)*3.3)
    const slope=rim-.93*Math.min(1,Math.max(0,(1-d)*3))
    tile[((y0+y)&511)*512+((x0+x)&511)]+=x/r*slope*.38
   }
  }
 }
 return tile
}
function geometry(n,w,h,box,tilt){
 const g=surface(w,h),im=g.createImageData(w,h),pts=new Float32Array(w*h*5),blend=new Float32Array(w*h)
 const [left,top,right,bottom]=box,ct=Math.cos(tilt),st=Math.sin(tilt)
 let count=0
 for(let row=0;row<h;row++){
  const sy=top+(row+.5)*(bottom-top)/h
  for(let col=0;col<w;col++){
   const sx=left+(col+.5)*(right-left)/w
   const z2=1-sx*sx-sy*sy
   if(z2<0)continue
   const t=(row*w+col)*4
   pts[count++]=t;pts[count++]=sx*ct+sy*st;pts[count++]=sy*ct-sx*st
   pts[count++]=Math.sqrt(z2);count++
   im.data[t+3]=Math.min(255,z2*n*85)
  }
 }
 return {n,w,h,box,g,im,blend,p:pts.subarray(0,count),v:new Float32Array(count),pitch:NaN}
}
// Crop geometry before allocating sample coordinates, even without WebGL.
// Store the projection until zoom or clipping changes, not on camera rotation.
function globe(i,map,size,angle,pitch,time,light,box){
 const n=Math.ceil(size/8)*8
 const w=Math.max(1,Math.round((box[2]-box[0])*n*.5))
 const h=Math.max(1,Math.round((box[3]-box[1])*n*.5))
 let a=cache[i]
 if(!a||a.n!==n||a.w!==w||a.h!==h||box.some((x,j)=>x!==a.box[j])){
  a=cache[i]=geometry(n,w,h,box,tilts[i])
 }
 const {p,v,im,g}=a,b=im.data
 const earth=i===3,day=earth?map.day:map
 const W=day.width,mask=W-1
 const tile=day.relief,amount=tile?clamp((n-360)/900):0
 const offset=angle*W/tau-.5
 if(a.width!==W){a.pitch=NaN;a.width=W}
 if(a.pitch===pitch&&a.light===light){
  if(a.offset===offset&&a.time===time)return g.canvas
  // Subpixel movement of distant bodies can reuse the previous shaded disk.
  if(i!==0&&!earth&&Math.abs(a.offset-offset)*n*Math.PI/W<.085)return g.canvas
 }
 const cp=Math.cos(pitch),sp=Math.sin(pitch),update=pitch!==a.pitch
 const sx=-Math.sin(light)*Math.cos(elevation[i]),sy=Math.sin(elevation[i]),sz=Math.cos(light)*Math.cos(elevation[i])
 const half=1/Math.sqrt(Math.max(.001,2+2*(sz*cp+sy*sp)))
 const drift=time*.85*W/2048
 const waveA=time*1.7*4096/tau,waveB=1024+time*4096/tau
 for(let j=0;j<p.length;j+=5){
  const t=p[j],x=p[j+1],y=p[j+2],z=p[j+3]
  if(update||light!==a.light){
   const Y=y*cp+z*sp,Z=z*cp-y*sp
   if(update){
    p[j+4]=W*.5+Math.atan2(x,Z)*W/tau
    const line=Math.max(0,Math.min(W/2-1,W*.25+Math.asin(Math.max(-1,Math.min(1,Y)))*W/tau-.5))
    v[j]=Math.floor(line)*W
    a.blend[t>>2]=line-Math.floor(line)
   }
   let mu=x*sx+Y*sy+Z*sz
   const rim=1-z
   let lit=.024+1.07*Math.sqrt(clamp((mu+.035)/1.035))
   if(i===6&&Y>0){
    const distance=Math.hypot(x-Y*sx/sy,Z-Y*sz/sy)
    if(distance>1.19&&distance<2.27)lit*=distance>1.91&&distance<1.99?.89:.46
   }
   // Faint earthshine keeps the dark side visible near new moon.
   if(i===9)lit+=.078*(1-clamp(mu*14+.5))
   v[j+1]=i?lit:.87+.21*z
   v[j+2]=i?mu:(x*28+y*12)*4096/tau
   v[j+3]=!i?(y*53-x*7)*4096/tau:earth?Math.pow(clamp((mu+z)*half),95)*clamp(mu*6):0
   v[j+4]=rim*rim*rim*clamp((mu+.28)*2)
  }
  const wave=i?0:sine[(waveA+v[j+2])&4095]*2+sine[(waveB+v[j+3])&4095]*1.5
  const u=p[j+4]+offset+wave
  const left=Math.floor(u),row=v[j],m=(row|(left&mask))*4,next=(row|((left+1)&mask))*4
  const stride=row<W*(W/2-1)?W*4:0
  let l=v[j+1]
  const mu=v[j+2],rim=v[j+4]
  const f=u-left,q=1-f,h=a.blend[t>>2]
  const a0=q*(1-h),a1=f*(1-h),a2=q*h,a3=f*h
  if(amount&&(!earth||mu>0)){
   const mx=left&511,nx=(left+1)&511,my=(row/W&511)*512,ny=(my+512)&262143
   const grain=tile[my+mx]*a0+tile[my+nx]*a1+tile[ny+mx]*a2+tile[ny+nx]*a3
   l*=1+grain*amount
  }
  const litSurface=!earth||mu>-.035
  const R=litSurface?day[m]*a0+day[next]*a1+day[m+stride]*a2+day[next+stride]*a3:0
  const G=litSurface?day[m+1]*a0+day[next+1]*a1+day[m+stride+1]*a2+day[next+stride+1]*a3:0
  const B=litSurface?day[m+2]*a0+day[next+2]*a1+day[m+stride+2]*a2+day[next+stride+2]*a3:0
  if(earth){
   const cloudU=u+drift,ix=Math.floor(cloudU),fraction=cloudU-ix
   const c0=row|(ix&mask),c1=row|((ix+1)&mask),step=stride>>2
   const cloud=((map.cloud[c0]*(1-h)+map.cloud[c0+step]*h)*(1-fraction)
    +(map.cloud[c1]*(1-h)+map.cloud[c1+step]*h)*fraction)/255
   const shadow=mu>-.035?map.cloud[row|((ix-3)&mask)]/255:0
   const ocean=clamp((B-R-12)/46)
   const night=clamp((.015-mu)*6)
   const city=night>0?Math.max(0,(map.night[m>>2]*a0+map.night[next>>2]*a1+
    map.night[(m+stride)>>2]*a2+map.night[(next+stride)>>2]*a3)-14)*night*(1-.59*cloud):0
   const haze=1-z
   const blue=(rim*1.65+haze*.21*clamp(mu*4))
   const gleam=v[j+3]*ocean*(1-cloud)*139
   const terrain=l*(1-cloud*.91)*(1-shadow*.28)
   const twilight=clamp(1-Math.abs(mu)*5)
   const clouds=cloud*(l*247+night*14)
   b[t]=2+R*terrain+clouds+gleam+blue*57+city*4.2+twilight*(9+cloud*27)
   b[t+1]=4+G*terrain+clouds+gleam+blue*115+city*2.55+twilight*4
   b[t+2]=10+B*terrain+clouds+gleam*.9+blue*196+city*1.1+twilight*9
  }else if(!i){
   b[t]=R*l*1.11;b[t+1]=G*l*.84+wave*3;b[t+2]=B*l*.54
  }else{
   const edge=(i===1||i===9?0:i===4?.36:i>=7?1:.6)*rim
   b[t]=R*l+edge*(i>=7?57:120)
   b[t+1]=G*l+edge*96
   b[t+2]=B*l+edge*(i>=7?180:76)
  }
 }
 Object.assign(a,{pitch,offset,time,light})
 g.putImageData(im,0,0)
 return g.canvas
}
// A continuous radial profile prevents subpixel gaps between hundreds of
// adjacent strokes. Resolve the narrowest bands only as the rings grow.
const ringProfiles=[96,256,1024,3072].map(n=>{
 const stops=[]
 for(let j=0;j<=n;j++){
  const t=j/n
  const gap=t>.667&&t<.731
  const density=gap?.036:t<.238?.18+.17*t:t<.667?.83:.55
  const stripes=.072*Math.sin(t*84)+.045*Math.cos(t*158)
   +(n>96?.066*Math.cos(t*492):0)+(n>256?.08*Math.sin(t*1870):0)
   +(n>1024?.048*Math.sin(t*6198):0)
  const opacity=t>.916&&t<.923?.06:clamp(density+(gap?.12:1)*stripes)
  const rgb=t<.238?'173,162,154':t<.667?'235,217,187':'220,203,178'
  stops.push([t,'rgba('+rgb+','+opacity.toFixed(3)+')'])
 }
 return stops
})
function rings(c,r,pitch,light,front){
 const tilt=Math.sin(pitch)
 if(Math.abs(tilt)<.006)return
 c.save()
 c.scale(1,-tilt)
 const from=front?0:Math.PI
 const bands=c.createRadialGradient(0,0,1.18*r,0,0,2.28*r)
 const scale=r*Math.sqrt(Math.abs(tilt))
 const stops=ringProfiles[scale<100?0:scale<340?1:scale<1100?2:3]
 for(const [position,color] of stops)bands.addColorStop(position,color)
 c.fillStyle=bands
 c.beginPath()
 c.arc(0,0,2.28*r,from,from+Math.PI)
 c.arc(0,0,1.18*r,from+Math.PI,from,true);c.fill()
 // Project Saturn's shadow radially away from the Sun.
 c.beginPath()
 c.arc(0,0,2.28*r,from,from+Math.PI)
 c.arc(0,0,1.18*r,from+Math.PI,from,true);c.clip()
 c.rotate(light-Math.PI/2)
 c.fillStyle='#01040ac9'
 c.beginPath();c.ellipse(0,0,r/Math.sin(.3),r,0,-Math.PI/2,Math.PI/2);c.fill()
 c.restore()
}
export function draw(c,i,map,x,y,r,angle,pitch,time,scale=1,light=.94,viewport=null){
 c.save();c.translate(x,y)
 const events=!i&&r>25?solarEvents(time,angle,pitch):null
 if(events)drawActivity(c,r,events,false)
 c.rotate(tilts[i])
 if(i===6)rings(c,r,pitch,light,false)
 if(i===3||i===7||i===8){
  const halo=c.createRadialGradient(0,0,r*.999,0,0,r*1.078)
  halo.addColorStop(0,'#68c8ffa3');halo.addColorStop(.24,'#337cff3c');halo.addColorStop(1,'#0644ff00')
  c.fillStyle=halo;c.globalAlpha=.4+.56*clamp(Math.cos(light)*.5+.5)
  c.fillRect(-1.1*r,-1.1*r,2.2*r,2.2*r);c.globalAlpha=1
 }
 const size=Math.max(48,r*2*scale)
 const detailed=detailBody===i&&r>46
 // Clip before rendering. At high zoom a large part of the sphere falls
 // outside the screen. Shade only visible pixels and rotate within the shader.
 const box=[-1,-1,1,1]
 if(viewport){
  const [w,h]=viewport
  box[0]=Math.max(-1,-x/r);box[1]=Math.max(-1,-y/r)
  box[2]=Math.min(1,(w-x)/r);box[3]=Math.min(1,(h-y)/r)
 }
 if(box[0]>=box[2]||box[1]>=box[3]){
  c.restore();return events
 }
 const gpu=detailed&&!detailMap&&renderer?.render(
   venusTerrain?10:i,size,angle,pitch,time,light,elevation[i],tilts[i],box)
 const texture=detailed&&detailMap?detailMap:map
 const image=gpu||globe(i,texture,size,angle,pitch,time,light,box)
 c.save()
 c.rotate(-tilts[i])
 c.drawImage(image,box[0]*r,box[1]*r,(box[2]-box[0])*r,(box[3]-box[1])*r)
 c.restore()
 if(events)drawActivity(c,r,events,true)
 if(i===6)rings(c,r,pitch,light,true)
 c.restore()
 return events
}
