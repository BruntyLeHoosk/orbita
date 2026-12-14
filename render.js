import {createRenderer,ringBands} from './gpu.js'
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
  glPreviewCache.length=0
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
// Only the inspected body can fade. Keep its temporary disk separate from
// the CPU detail projection, even when both disks have the same dimensions.
const glPreviewCache=[]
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
  tile.east=new Float32Array(tile.length)
  tile.south=new Float32Array(tile.length)
  const count=body===1?950:body===9?520:body===4?345:115
  for(let i=0;i<count;i++){
   const x0=random()*512|0,y0=random()*512|0,r=1.6+random()**3*4.2
   const extent=Math.ceil(r*1.35)
   for(let y=-extent;y<=extent;y++)for(let x=-extent;x<=extent;x++){
    const d=Math.sqrt(x*x+y*y)/r
    if(d>1.35)continue
    const rim=Math.max(0,1-Math.abs(1.05-d)*3.3)
    const slope=rim-.93*Math.min(1,Math.max(0,(1-d)*3))
    const index=((y0+y)&511)*512+((x0+x)&511)
    tile.east[index]+=x/r*slope*.38
    tile.south[index]+=y/r*slope*.38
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
function globe(i,map,size,angle,pitch,time,light,box,preview=false){
 const slots=preview?glPreviewCache:cache
 const n=Math.min(preview?420:Infinity,Math.ceil(size/8)*8)
 const w=Math.max(1,Math.round((box[2]-box[0])*n*.5))
 const h=Math.max(1,Math.round((box[3]-box[1])*n*.5))
 let a=slots[i]
 if(!a||a.n!==n||a.w!==w||a.h!==h||box.some((x,j)=>x!==a.box[j])){
  a=slots[i]=geometry(n,w,h,box,tilts[i])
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
 const penumbra=.014+2.4/n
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
   const mu=x*sx+Y*sy+Z*sz
   const rim=1-z,rim3=rim*rim*rim
   if(earth){
    // Reuse the lighting cache for shadow coordinates and specular.
    // Cloud motion and spin only change the longitude of both samples.
    const lat=Math.max(.001,Math.sqrt(x*x+Z*Z))
    const reach=.0011*W/(.52+Math.max(0,mu))
    v[j+1]=reach*(Z*sx-x*sz)/(lat*Math.max(.2,lat))
    v[j+2]=mu
    v[j+3]=Math.pow(clamp((mu+z)*half),115)*atmoSmooth(0,.24,mu)
    v[j+4]=Math.max(0,Math.min(W/2-1,v[j]/W+a.blend[t>>2]+reach*(sy-Y*mu)/lat))
   }else if(!i){
    v[j+1]=.86+.19*z
    v[j+2]=(x*28+y*12)*4096/tau
    v[j+3]=(y*53-x*7)*4096/tau
    v[j+4]=rim3*rim3
   }else{
    let lit=.024+1.07*Math.sqrt(clamp((mu+.035)/1.035))
    if(i===6&&Y>0){
     const dx=x-Y*sx/sy,dz=Z-Y*sz/sy
     lit*=1-.72*ringDensity(Math.sqrt(dx*dx+dz*dz),penumbra)
    }
    // Faint earthshine keeps the dark side visible near new moon.
    if(i===9)lit+=.078*(1-clamp(mu*14+.5))
    v[j+1]=lit
    v[j+4]=rim3*clamp((mu+.28)*2)
    if(tile?.east){
     const lat=Math.max(.001,Math.sqrt(x*x+Z*Z))
     v[j+2]=(Z*sx-x*sz)/lat
     v[j+3]=(sy-Y*mu)/lat
    }
   }
  }
  const wave=i?0:sine[(waveA+v[j+2])&4095]*2+sine[(waveB+v[j+3])&4095]*1.5
  const u=p[j+4]+offset+wave
  const left=Math.floor(u),row=v[j],m=(row|(left&mask))*4,next=(row|((left+1)&mask))*4
  const stride=row<W*(W/2-1)?W*4:0
  const mu=v[j+2]
  let l=earth?(.019+1.07*Math.sqrt(clamp((mu+.1)/1.1)))*atmoSmooth(-.1,.105,mu):v[j+1]
  let heat=0
  const f=u-left,q=1-f,h=a.blend[t>>2]
  const a0=q*(1-h),a1=f*(1-h),a2=q*h,a3=f*h
  if(amount&&(!earth||mu>0)){
   const mx=left&511,nx=(left+1)&511,my=(row/W&511)*512,ny=(my+512)&262143
   let grain=tile[my+mx]*a0+tile[my+nx]*a1+tile[ny+mx]*a2+tile[ny+nx]*a3
   if(tile.east){
    const {east,south}=tile
    grain+=v[j+2]*(east[my+mx]*a0+east[my+nx]*a1+east[ny+mx]*a2+east[ny+nx]*a3)
    grain+=v[j+3]*(south[my+mx]*a0+south[my+nx]*a1+south[ny+mx]*a2+south[ny+nx]*a3)
   }
   if(i)l*=1+grain*amount
   else heat=grain*amount
  }
  const litSurface=!earth||mu>-.1
  const R=litSurface?day[m]*a0+day[next]*a1+day[m+stride]*a2+day[next+stride]*a3:0
  const G=litSurface?day[m+1]*a0+day[next+1]*a1+day[m+stride+1]*a2+day[next+stride+1]*a3:0
  const B=litSurface?day[m+2]*a0+day[next+2]*a1+day[m+stride+2]*a2+day[next+stride+2]*a3:0
  if(earth){
   const cloudU=u+drift
   const cloud=atmoCloud(map.cloud,mask,cloudU,row,h,stride>>2)
   let shadow=0
   if(mu>0){
    const shadowY=v[j+4],line=Math.floor(shadowY)
    shadow=atmoCloud(map.cloud,mask,cloudU+v[j+1],line*W,shadowY-line,line<W/2-1?W:0)*atmoSmooth(0,.18,mu)
   }
   const haze=1-z,rim=(1.36*haze*haze*haze+.18*haze)*atmoSmooth(-.32,.48,mu)
   const ocean=atmoSmooth(.04,.24,(B-R)/255)
   const night=1-atmoSmooth(-.265,.065,mu)
   const city=night>0?Math.max(0,(map.night[m>>2]*a0+map.night[next>>2]*a1+
    map.night[(m+stride)>>2]*a2+map.night[(next+stride)>>2]*a3)-.052*255)*night*(1-.6*cloud):0
   const surfaceLight=l*(1-cloud*.96)
   const terrain=surfaceLight*(1-shadow*.3)
   const gleam=v[j+3]*ocean*surfaceLight*255
   const amber=(.052+.13*cloud)*(1-atmoSmooth(0,.19,Math.abs(mu+.018)))*255
   const clouds=cloud*(l*.96*.99+night*.068)*255
   b[t]=R*terrain+clouds+.51*gleam+255*(.25*rim+.006*night)+city*4+amber
   b[t+1]=G*terrain+clouds+.52*gleam+255*(.55*rim+.014*night)+city*2.55+amber*.51
   b[t+2]=B*terrain+clouds+.49*gleam+255*(rim+.038*night)+city*1.24+amber*.19
  }else if(!i){
   // Match the shader's temperature ramp and limb brightening.
   const intensity=G/255+heat+wave*.009,rim=v[j+4]
   const hot=atmoSmooth(.08,.72,intensity),white=atmoSmooth(.62,1,intensity)
   b[t]=255*((.86+.31*hot+.04*white)*l+.18*rim)
   b[t+1]=255*((.115+.425*hot+.31*white)*l+.28*rim)
   b[t+2]=255*((.008+.02*hot+.31*white)*l+.09*rim)
  }else{
   const edge=(i===1||i===9?0:i===4?.36:i>=7?1:.6)*v[j+4]
   b[t]=R*l+edge*(i>=7?57:120)
   b[t+1]=G*l+edge*96
   b[t+2]=B*l+edge*(i>=7?180:76)
  }
 }
 Object.assign(a,{pitch,offset,time,light})
 g.putImageData(im,0,0)
 return g.canvas
}
function atmoCloud(map,mask,u,row,h,step){
 const ix=Math.floor(u),f=u-ix
 const a=row|(ix&mask),b=row|((ix+1)&mask)
 return ((map[a]*(1-h)+map[a+step]*h)*(1-f)+(map[b]*(1-h)+map[b+step]*h)*f)/255
}
function atmoSmooth(low,high,value){
 const t=clamp((value-low)/(high-low))
 return t*t*(3-2*t)
}
function atmoRim(c,i,r,pitch,light){
 // Project the same light vector used by globe() into the tilted disk.
 // Offset the falloff toward the Sun, but keep the inner limb circular.
 const ce=Math.cos(elevation[i]),se=Math.sin(elevation[i])
 const x=-Math.sin(light)*ce,z=Math.cos(light)*ce
 const y=se*Math.cos(pitch)-z*Math.sin(pitch)
 const phase=z*Math.cos(pitch)+se*Math.sin(pitch)
 const shift=.033*Math.hypot(x,y)
 const halo=c.createRadialGradient(.033*x,.033*y,.999-shift,.033*x,.033*y,1.078-shift)
 halo.addColorStop(0,i===7?'#98efffd2':'#68c8ffd2')
 halo.addColorStop(.24,i===7?'#52c9e64c':'#337cff4c')
 halo.addColorStop(1,'#0644ff00')
 const limb=new Path2D()
 limb.arc(0,0,1.08,0,tau)
 limb.moveTo(.994,0)
 limb.arc(0,0,.994,0,-tau,true)
 c.save()
 c.scale(r,r)
 c.fillStyle=halo
 c.globalAlpha*=.12+.82*atmoSmooth(-1,.38,phase)
 c.fill(limb)
 c.restore()
}
function ringDensity(d,blur){
 let dust=0,previous=0
 for(let j=0;j<ringBands.length;j++){
  const edge=ringBands[j][0],density=ringBands[j][1]
  if(d<=edge-blur)break
  dust+=(density-previous)*atmoSmooth(edge-blur,edge+blur,d)
  previous=density
 }
 return dust
}
// Use planet radii in gradient space. The same gradient survives changes of
// scale, light and orientation and can also be reused by thumbnails.
const ringProfiles=new Map()
function ringProfile(c,pixels){
 // Three levels per octave, bounded even at extreme zoom. Filter each
 // frequency with a Gaussian pixel footprint before sampling the profile.
 const level=Math.floor(3*Math.log2(Math.max(8,Math.min(4096,pixels))))
 if(ringProfiles.has(level))return ringProfiles.get(level)
 const width=2**(level/3),n=Math.ceil(2*width)
 const weight=w=>Math.exp(-.5*(.68*w/width)**2)
 const a=.072*weight(84),b=.045*weight(158),d=.066*weight(492)
 const e=.08*weight(1870),f=.048*weight(6198)
 const gradient=c.createRadialGradient(0,0,1.18,0,0,2.28)
 let band=0
 for(let j=0;j<=n;j++){
  const t=j/n,r=1.18+1.1*t
  while(band<ringBands.length-2&&r>=ringBands[band+1][0])band++
  const density=ringDensity(r,1.1/width)
  const stripes=a*Math.sin(t*84)+b*Math.cos(t*158)+d*Math.cos(t*492)
   +e*Math.sin(t*1870)+f*Math.sin(t*6198)
  const opacity=clamp(density+Math.min(1,density*3)*stripes)
  gradient.addColorStop(t,'rgba('+ringBands[band][2]+','+opacity.toFixed(3)+')')
 }
 ringProfiles.set(level,gradient)
 return gradient
}
function rings(c,r,pitch,light,dpr){
 const tilt=Math.sin(pitch)
 if(Math.abs(tilt)<.006)return
 const pixels=1.1*r*dpr*Math.abs(tilt)
 const bands=ringProfile(c,pixels)
 function annulus(inner,outer){
  const path=new Path2D()
  path.arc(0,0,outer,0,tau)
  path.moveTo(inner,0)
  path.arc(0,0,inner,0,-tau,true)
  return path
 }
 c.save()
 c.scale(r,r)
 // Cut out the far hemisphere before flattening the ring plane. A single
 // uninterrupted annulus avoids a hairline seam across the major axis.
 const visible=new Path2D()
 visible.rect(-2.3,-2.3,4.6,4.6)
 const from=tilt<0?0:Math.PI
 visible.moveTo(tilt<0?1:-1,0)
 visible.arc(0,0,1,from,from-Math.PI,true)
 visible.closePath()
 c.clip(visible)
 c.scale(1,-tilt)
 c.fillStyle=bands
 c.fill(annulus(1.18,2.28))
 // In the ring plane the shadow is half an ellipse pointing away from
 // the Sun. Keep the Cassini and Encke gaps clear even over the globe.
 const alpha=c.globalAlpha
 const blur=.036+Math.min(.18,1.1/pixels)
 const shadow=c.createRadialGradient(0,0,1-blur,0,0,1+blur)
 shadow.addColorStop(0,'#01040a')
 shadow.addColorStop(1,'#01040a00')
 c.fillStyle=shadow
 for(let j=0;j<ringBands.length-1;j++){
  const [inner,dust]=ringBands[j]
  if(dust<.1)continue
  c.save()
  c.clip(annulus(inner,ringBands[j+1][0]))
  c.rotate(light-Math.PI/2)
  c.scale(-1/Math.sin(elevation[6]),1)
  c.globalAlpha=alpha*dust*.94
  c.fillRect(0,-1-blur,1+blur,2+2*blur)
  c.restore()
 }
 c.restore()
}
export function draw(c,i,map,x,y,r,angle,pitch,time,scale=1,light=.94,viewport=null,options=null){
 const {opacity=1,detail=true,moving=false,dpr=viewport?.[2]??1,preview=0}=options??{}
 const alpha=c.globalAlpha*clamp(opacity)
 if(!alpha||r<=0)return null
 const events=i===0?solarEvents(time,angle,pitch):null
 // Clip before rendering. At high zoom a large part of the sphere falls
 // outside the screen. Shade only visible pixels and rotate within the shader.
 const box=[-1,-1,1,1]
 if(viewport){
  const [w,h]=viewport
  box[0]=Math.max(-1,-x/r);box[1]=Math.max(-1,-y/r)
  box[2]=Math.min(1,(w-x)/r);box[3]=Math.min(1,(h-y)/r)
 }
 c.save()
 try{
  c.globalAlpha=alpha
  c.translate(x,y)
  c.rotate(tilts[i])
  if(events&&r>25){
   // During a fade the rear half must stay hidden behind the translucent
   // disk. Clip in place instead of compositing a body-sized buffer.
   if(alpha<1){
    const outside=new Path2D()
    outside.rect(-2.5*r,-2.5*r,5*r,5*r)
    outside.moveTo(r,0)
    outside.arc(0,0,r,0,-tau,true)
    c.save()
    c.clip(outside)
   }
   drawActivity(c,r,events,false,dpr,moving)
   if(alpha<1)c.restore()
  }
  if(box[0]<box[2]&&box[1]<box[3]){
   const size=Math.max(48,r*2*scale)
   const detailed=detail&&detailBody===i&&r>46
   const gpu=detailed&&!detailMap&&renderer?.render(
     venusTerrain?10:i,size,angle,pitch,time,light,elevation[i],tilts[i],box)
   const cpu=detailed&&detailMap
   const image=gpu||globe(i,cpu||map,size,angle,pitch,time,light,box)
   const weight=preview>0&&(gpu||cpu)?clamp(preview):0
   const left=box[0]*r,top=box[1]*r,w=(box[2]-box[0])*r,h=(box[3]-box[1])*r
   c.rotate(-tilts[i])
   // Source-over attenuates the detail by (1 - alpha * weight). Compensate
   // during a body fade so the two layers together retain the body's opacity.
   if(weight&&alpha<1)c.globalAlpha=alpha*(1-weight)/(1-alpha*weight)
   c.drawImage(image,left,top,w,h)
   if(weight){
    c.globalAlpha=alpha*weight
    c.drawImage(globe(i,map,size,angle,pitch,time,light,box,true),left,top,w,h)
    c.globalAlpha=alpha
   }else if(detailed&&glPreviewCache[i])glPreviewCache.length=0
   c.rotate(tilts[i])
  }
  if(i===3||i===7||i===8)atmoRim(c,i,r,pitch,light)
  if(events&&r>25)drawActivity(c,r,events,true,dpr,moving)
  if(i===6)rings(c,r,pitch,light,dpr)
 }finally{c.restore()}
 return events
}
