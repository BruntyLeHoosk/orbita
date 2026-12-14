import {soundtrack,soundInfo} from './audio.js'
import data from './data.js'
import {load,draw,surface,inspect,accelerated} from './render.js'
const VERSION='5.0'
const $=s=>document.querySelector(s),id=s=>$('#'+s),canvas=id('space'),c=canvas.getContext('2d'),panel=$('aside'),dialog=$('dialog')
const icons={
 catalog:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 skip:'M5 5l10 7L5 19z M18 5v14',
 music:'M9 17V6l11-3v12M9 17a3.5 2.8 0 1 1-7 0 3.5 2.8 0 1 1 7 0M20 15a3.5 2.8 0 1 1-7 0 3.5 2.8 0 1 1 7 0',
 sound:'M3 9h4l5-4v14l-5-4H3z M16 9q3 3 0 6 M19 6q6 6 0 12',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2.2Q12 12 12 14 M12 17v.2',
 full:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
 close:'M6 6l12 12M18 6 6 18',play:'M9 6v12m6-12v12',start:'M7 5l11 7-11 7z',
 fast:'M5 6l6 6-6 6m8-12 6 6-6 6',slow:'M19 6l-6 6 6 6M11 6l-6 6 6 6',
 paths:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 20A11 5 -45 1 1 20 4 11 5 -45 1 1 4 20',
 names:'M3 3h9l10 10-9 9L3 12z M9 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
 minus:'M5 12h14',plus:'M5 12h14M12 5v14',reset:'M4 10a8.5 8.5 0 1 1 1 7M4 4v6h6',
 mouse:'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0zM12 7v4',
 external:'M13 5h6v6M19 5l-9 9M10 7H5v12h12v-5'
}
const icon=(k,size=20)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(k==='play'?3:1.65)+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>'
document.querySelectorAll('button').forEach(b=>{
 if(b.title&&!b.textContent.trim())b.setAttribute('aria-label',b.title)
 if(icons[b.id])b.innerHTML=icon(b.id)+b.innerHTML
})
const audio=soundtrack(id('music'),id('sound'),id('skip'),id('track'))
function enableAudio(e){
 if(!e.target.closest?.('#music,#sound,#skip,#graphics,.ambient,.sound-info'))audio.unlock()
}
document.addEventListener('click',enableAudio,true)
document.addEventListener('keydown',enableAudio,true)
let maps,sky,night,cloud
try{
 [maps,sky,night,cloud]=await Promise.all([Promise.all(data.map((_,i)=>load(i))),load('sky'),load('earth_nightmap'),load('earth_clouds')])
}catch(error){
 id('loader').classList.add('failed')
 $('#loader p').textContent='Mapy těles se nepodařilo načíst. Zkontrolujte připojení a načtěte stránku znovu.'
 id('reload').hidden=false
 id('reload').onclick=()=>location.reload()
 throw error
}
maps[3]={day:maps[3],night,cloud}
// One animation second represents 20 simulated minutes at 1×.
const hours=[609.12,1407.6,-5832,23.934,24.623,9.925,10.7,-17.24,16.11]
const years=[Infinity,88,224.7,365.26,687,4332.6,10759,30687,60190]
const initialPitch=[0,0,-.08,-.51,0,-.06,-.31,-.17,-.18,0]
const baseLight=[0,.92,.82,1.37,1,.85,.86,.92,.94,0]
const initialLon=[0,0,0,.33,.15,-.52,0,0,-.15,0]
const radii=[.146,.012,.021,.024,.016,.058,.045,.026,.025]
const EARTH=3,MOON=9
const order=[0,1,2,EARTH,MOON,4,5,6,7,8]
const navSlugs=['slunce','merkur','venuse','zeme','mars','jupiter','saturn','uran','neptun','mesic']
const navTints=['#ffb14a','#a8a097','#e8cd96','#5b9cf0','#d4633c','#dcb891','#e8d6a8','#aee3e8','#5f7fee','#c9c9cc']
const navDots=[15,6,8,8,7,12,11,10,10,5]
const uiReduced=matchMedia('(prefers-reduced-motion: reduce)')
const uiDiameter=data.map(d=>Number(d[2].replace(/\s/g,'')))
function neighbor(i,step){
 if(i<0)return step>0?order[0]:order.at(-1)
 return order[(order.indexOf(i)+order.length+step)%order.length]
}
// Sidereal motion sets the orbit. Elongation from the Sun sets the phases.
const lunarOrbit=27.322,lunarCycle=1/(1/lunarOrbit-1/years[EARTH])
const circle=Math.PI*2,lunarEpoch=2.66
function elongation(){
 return ((lunarEpoch+time*circle/(72*lunarCycle))%circle+circle)%circle
}
function lunarControls(){
 const angle=elongation(),p=Math.round(50*(1-Math.cos(angle)))
 const growing=angle<Math.PI
 const name=p===0?'Nov':p===100?'Úplněk':Math.abs(p-50)<2?
  (growing?'První čtvrť':'Poslední čtvrť'):growing?'Dorůstá':'Couvá'
 const label=name+' · '+p+' %'
 const slider=id('lunarTime')
 if(!slider.matches?.(':active'))slider.value=angle/circle*1000
 if(id('lunarPhase').textContent!==label){
  id('lunarPhase').textContent=label
  slider.setAttribute('aria-valuetext',label)
 }
 document.querySelectorAll('.phases button').forEach((b,j)=>b.classList.toggle('active',Math.cos(turn-j*Math.PI)>.96))
}
let cameraMove
function phase(index){
 const side=Math.sin(baseLight[3]+turn)<0?-1:1
 const angle=selected===MOON?index*Math.PI:[0,side*Math.PI/2,Math.PI][index]-baseLight[3]
 const delta=angle-turn
 camStill()
 cameraMove={start:performance.now(),duration:920,from:turn,to:turn+Math.atan2(Math.sin(delta),Math.cos(delta)),pitch,toPitch:selected===MOON?0:-.37}
}
function moveCamera(now){
 if(!cameraMove)return
 const m=cameraMove,t=uiReduced.matches?1:Math.min(1,Math.max(0,(now-m.start)/m.duration)),k=t*t*(3-2*t)
 turn=m.from+(m.to-m.from)*k
 pitch=m.pitch+(m.toPitch-m.pitch)*k
 if(t===1)cameraMove=null
}
let w,h,dpr,bg,mobile,selected=-1,dx=0,dy=0,time=0,speed=2,paused=false,drag,turn=0,pitch=0,showPaths=true,showNames=true
const rates=[.1,.5,1,2,5,10,50],points=[]
// The overview keeps its own framing, so returning from a body restores it.
const camOv={zoom:1,target:1,ax:0,ay:0},camDz={zoom:1,target:1}
const cam={view:{s:1,x:0,y:0},from:null,start:0,duration:0,k:1,ease:1,prev:-1,hold:[]}
const camPose=initialPitch.map(pitch=>({turn:0,pitch}))
const camWorldPoints=[],camSeen=new Float32Array(data.length).fill(1),camPainted=[]
let camGhost=null,camCoast=null,camLayout
let uiContext=0,uiLabels=0,uiActive=false,uiSlow=0,uiFreshDetail=-Infinity,uiDetailReady=false
let hoverIndex=-1
const clampTo=(low,high,x)=>Math.max(low,Math.min(high,x))
const labels=data.map(([name],i)=>{
 const b=document.createElement('button');b.textContent=name;if(i===MOON)b.className='moon'
 b.onclick=()=>select(i)
 b.onpointerenter=b.onfocus=()=>hoverSet(i)
 b.onpointerleave=b.onblur=()=>hoverSet(-1)
 id('labels').append(b);return b
})
const navButtons=[]
order.forEach(i=>{
 const b=document.createElement('button'),name=data[i][0]
 b.innerHTML='<b style="--d:'+navDots[i]+'px;--c:'+navTints[i]+'"></b><span>'+name+'</span>'
 b.title=name;b.setAttribute('aria-label',name)
 b.onclick=()=>select(i)
 id('navigator').append(b);navButtons[i]=b
})
function hoverSet(i){
 if(i===hoverIndex)return
 labels[hoverIndex]?.classList.remove('hover')
 hoverIndex=i
 labels[i]?.classList.add('hover')
 dirty=true
}
// Render the belt once, then rotate the entire orbital plane.
const belt=surface(1800)
belt.fillStyle='#cec3ac'
for(let j=1;j<=1900;j++){
 const a=j*123.54,D=(.487+.013*Math.sin(j*72)+.011*Math.sin(j*77))*1740
 belt.globalAlpha=.28+.19*Math.sin(j)
 belt.fillRect(900+D*Math.cos(a),900+D*Math.sin(a),1+j%3*.45,2)
}
let dirty=true,previousState=''
let graphics='auto',terrainView=false,requested=0,renderStep=0,frameDebt=0,dragUntil=0
let maxDetailTimer
try{
 const saved=localStorage.getItem('orbita.graphics')
 if(['eco','auto','max'].includes(saved))graphics=saved
}catch{}
function fetchDetail(size){
 const i=selected
 requested=size
 if(i>=0)id('quality').textContent='Načítání…'
 inspect(i,(width,layer)=>{
  dirty=true
  if(width&&!uiDetailReady){uiDetailReady=true;uiFreshDetail=performance.now()}
  id('quality').textContent=width?'Mapa '+width/1024+'K'+(layer?' + vrstva '+layer/1024+'K':''):'Náhled'
 },terrainView,size)
}
function requestDetail(reset=false){
 clearTimeout(maxDetailTimer)
 const diameter=Math.min(w*(mobile?.68:.412),h*(mobile?.348:.64))*camDz.target*dpr*(selected===6?.63:1)
 const full=graphics==='max'||(graphics==='auto'&&diameter>=1200)
 if(reset){
  requested=0
  fetchDetail(full?8192:4096)
 }else if(full&&requested<8192){
  // Let a wheel gesture settle before decoding the largest level.
  maxDetailTimer=setTimeout(()=>fetchDetail(8192),160)
 }
}
function budget(fast,dt,moving){
 if(graphics!=='auto'||moving||!fast||dt<=0||dt>200||paused)return
 frameDebt+=dt>29?3:dt<21?-1:0
 if(frameDebt>32){renderStep=Math.min(2,renderStep+1);frameDebt=0}
 if(frameDebt< -100){renderStep=Math.max(0,renderStep-1);frameDebt=0}
 frameDebt=Math.min(33,Math.max(-101,frameDebt))
}
function renderResolution(i,r,x,y,fast,moving,interacting){
 const diameter=2*r*dpr
 const width=Math.max(1,Math.min(w,x+r)-Math.max(0,x-r))
 const height=Math.max(1,Math.min(h,y+r)-Math.max(0,y-r))
 const pixels=width*height*dpr*dpr
 if(i===MOON&&selected!==MOON&&!moving)return 330
 // A flight shades each visible body within the same budget as a 420 px disk.
 if(moving)return Math.max(420,diameter*Math.min(1,Math.sqrt(176000/pixels)))
 if(i!==selected)return i===0?620:400
 const eco=graphics==='eco',max=graphics==='max'
 if(fast){
  if(max||paused&&!interacting)return diameter
  const factor=eco?.75:[1,.84,.68][renderStep]
  const limit=eco?1100000:interacting?1500000:5100000
  return diameter*Math.min(factor,Math.sqrt(limit/pixels))
 }
 // A software renderer shades every visible pixel in JavaScript. Resolve at
 // higher quality after pausing and keep live work bounded on slower CPUs.
 const live=i===3?280000:i===0?290000:610000
 const limit=interacting?245000:paused?1950000:max?1100000:eco?210000:live
 return Math.min(8192,diameter*Math.min(1,Math.sqrt(limit/pixels)))
}

// Smooth zoom and pan between two views (van Wijk and Nuij, 2003). A view is
// the world point at the screen centre and the visible world width.
function camPath(a,b){
 const rho=Math.SQRT2,ux=b[0]-a[0],uy=b[1]-a[1],d2=ux*ux+uy*uy
 if(d2<1e-9){
  const S=Math.log(b[2]/a[2])/rho
  return {S:Math.abs(S),at:t=>[a[0]+t*ux,a[1]+t*uy,a[2]*Math.exp(rho*t*S)]}
 }
 const d1=Math.sqrt(d2)
 const b0=(b[2]*b[2]-a[2]*a[2]+4*d2)/(4*a[2]*d1),b1=(b[2]*b[2]-a[2]*a[2]-4*d2)/(4*b[2]*d1)
 const r0=Math.log(Math.sqrt(b0*b0+1)-b0),r1=Math.log(Math.sqrt(b1*b1+1)-b1)
 const S=(r1-r0)/rho,cosh0=Math.cosh(r0)
 return {S,at:t=>{
  const s=t*S,u=a[2]/(2*d1)*(cosh0*Math.tanh(rho*s+r0)-Math.sinh(r0))
  return [a[0]+u*ux,a[1]+u*uy,a[2]*cosh0/Math.cosh(rho*s+r0)]
 }}
}
const camBox=v=>[(w/2-v.x)/v.s,(h/2-v.y)/v.s,w/v.s]
function camWorld(){
 const L=mobile?h:w,X=mobile?w*.39:-.017*w,Y=mobile?h*.115:h*.507,b=mobile?.51:.49
 const unit=Math.min(L,(mobile?w:h)*1.95)
 const dist=mobile?[0,.122,.201,.28,.37,.481,.607,.715,.782]:[0,.201,.276,.366,.451,.563,.74,.875,.961]
 const angles=mobile?[0,.48,-.38,.35,-.24,.18,-.16,.19,-.085]:[0,.27,-.23,.093,-.206,-.12,.122,-.158,-.216]
 for(let i=0;i<MOON;i++){
  const a=angles[i]+time*circle/(72*years[i]),D=L*dist[i]
  camWorldPoints[i]={x:X+D*(mobile?b*Math.sin(a):Math.cos(a)),y:Y+D*(mobile?Math.cos(a):b*Math.sin(a)),
   r:mobile&&!i?h*.059:unit*radii[i],a,D}
 }
 // Relative distances are compressed to keep the pair in the viewport.
 const earth=camWorldPoints[EARTH],a=-1.24+(mobile?-1:1)*time*circle/(72*lunarOrbit)
 const d=Math.max(earth.r*2.08,unit*.053)
 camWorldPoints[MOON]={x:earth.x+Math.cos(a)*d,y:earth.y+Math.sin(a)*d*.76,r:earth.r*.273,D:d}
 camLayout={L,X,Y,b}
}
function camTarget(){
 if(selected<0)return {s:camOv.zoom,x:w/2*(1-camOv.zoom)+dx,y:h/2*(1-camOv.zoom)+dy}
 const p=camWorldPoints[selected]
 const s=Math.min(w*(mobile?.34:.206),h*(mobile?.174:.32))*(selected===6?.63:1)*camDz.zoom/p.r
 return {s,x:w*(mobile?.5:.294)-p.x*s,y:h*(mobile?.285:.49)-p.y*s}
}
function camBegin(duration=-1){
 cam.hold=data.map((_,i)=>camAmount(i))
 cam.from={...cam.view};cam.start=performance.now();cam.duration=duration;cam.k=0;cam.ease=0;cam.prev=-1
 dirty=true
}
function camUpdate(now){
 const target=camTarget()
 cam.view=target;cam.k=cam.ease=1
 if(!cam.from)return
 const path=camPath(camBox(cam.from),camBox(target))
 if(cam.duration<0)cam.duration=clampTo(620,1400,380+330*path.S)
 const t=uiReduced.matches||!cam.duration?1:Math.min(1,(now-cam.start)/cam.duration)
 if(t>=1){cam.from=null;return}
 const e=t<.5?4*t*t*t:1-(-2*t+2)**3/2,[x,y,width]=path.at(e),s=w/width
 cam.view={s,x:w/2-x*s,y:h/2-y*s};cam.k=t;cam.ease=e
}
// How far the camera has settled on a body: 1 in its detail, 0 elsewhere.
// An interrupted flight continues from the amounts it had reached.
function camAmount(i){
 const to=i===selected?1:0
 return cam.from?cam.hold[i]+(to-cam.hold[i])*cam.ease:to
}
const camAngle=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t
function camFade(value,target,ms,tau){
 if(value===target)return value
 if(uiReduced.matches)return target
 const next=value+(target-value)*(1-Math.exp(-ms/tau))
 if(Math.abs(next-target)<.008)return target
 uiActive=true
 return next
}
function camZoomTo(z){
 dx=(dx+w/2-camOv.ax)*z/camOv.zoom+camOv.ax-w/2
 dy=(dy+h/2-camOv.ay)*z/camOv.zoom+camOv.ay-h/2
 camOv.zoom=z
}
function camStill(){camCoast=null}
// Eased zoom and the momentum left by a drag. Returns whether either still runs.
function camGlide(ms){
 let active=false
 const blend=uiReduced.matches?1:1-Math.exp(-ms/85)
 for(const [state,apply] of [[camOv,camZoomTo],[camDz,z=>camDz.zoom=z]]){
  if(state.zoom===state.target)continue
  const next=state.zoom+(state.target-state.zoom)*blend
  if(Math.abs(next-state.target)<state.target*.0015)apply(state.target)
  else{apply(next);active=true}
 }
 if(camCoast){
  const m=camCoast,fade=Math.exp(-ms/(m.spin?300:240))
  if(m.spin){
   turn+=m.vx*ms;pitch=clampTo(-1.54,1.54,pitch+m.vy*ms)
  }else{dx+=m.vx*ms;dy+=m.vy*ms}
  m.vx*=fade;m.vy*=fade
  if(Math.hypot(m.vx,m.vy)<(m.spin?.00004:.012))camCoast=null
  else active=true
 }
 return active
}
// An image of the body as it stood in its detail, shown while the camera
// leaves. The detail texture itself is released at once.
function camSnapshot(i){
 const p=points[i],a=camPainted[i]
 if(!p||!a||p.r<60||uiReduced.matches)return null
 const reach=i===6?2.4:i===0?2.45:1.1
 const size=Math.min(1500,Math.ceil(2*reach*p.r*Math.min(dpr,1.5))),density=size/(2*reach*p.r)
 const g=surface(size)
 g.scale(density,density)
 draw(g,i,maps[i],reach*p.r,reach*p.r,p.r,a.lon,a.pitch,time,density,a.light,null,{dpr:density})
 return {i,canvas:g.canvas,r:p.r,reach}
}

let starTile,starPattern,starDensity=1,starX=0,starY=0,starTurn=0,starPitch=0
function starBuild(){
 // A small repeating layer in front of the fixed sky gives the camera depth.
 const size=720
 starDensity=Math.min(2,dpr)
 starTile=surface(size*starDensity)
 starTile.scale(starDensity,starDensity)
 let seed=211
 const random=()=>((seed=seed*16807%2147483647)/2147483647)
 for(let j=0;j<size*size/400;j++){
  const x=3+random()*(size-6),y=3+random()*(size-6),s=.2+random()**5*1.05
  starTile.fillStyle=['#ffffff','#bbd5ff','#fff1d2'][j%3];starTile.globalAlpha=.3+random()*.66
  starTile.beginPath();starTile.arc(x,y,s,0,circle);starTile.fill()
 }
 starPattern=c.createPattern(starTile.canvas,'repeat')
}
function starDraw(view){
 if(!starPattern?.setTransform)return
 starX+=(turn-starTurn)*88;starY+=(pitch-starPitch)*88
 starTurn=turn;starPitch=pitch
 const depth=.06*view.s**.35,grow=view.s**.03
 const x=starX-depth*((w/2-view.x)/view.s-w/2),y=starY-depth*((h/2-view.y)/view.s-h/2)
 starPattern.setTransform(new DOMMatrix().translateSelf(w/2,h/2).scaleSelf(grow).translateSelf(x-w/2,y-h/2).scaleSelf(1/starDensity))
 c.fillStyle=starPattern
 c.fillRect(0,0,w,h)
}

let uiLabelSizes=[],uiLabelSide=[],uiLabelText=[]
function uiMeasure(){
 const box=id('labels'),was=box.hidden
 box.hidden=false
 uiLabelSizes=labels.map(b=>{const off=b.hidden;b.hidden=false;const size=[b.offsetWidth,b.offsetHeight];b.hidden=off;return size})
 box.hidden=was
 dirty=true
}
// Try a few places around each body and keep the previous one while it fits.
function uiPlaceLabels(){
 const placed=[],top=mobile?50:82,bottom=h-(mobile?54:90)
 const clear=(i,cx,ty,lw,lh,pad)=>{
  const x0=cx-lw/2+4-pad,x1=cx+lw/2-4+pad,y0=ty+6-pad,y1=ty+lh-6+pad
  if(x0<4||x1>w-4||y0<top||y1>bottom)return false
  for(const [a,b,c2,d] of placed)if(x0<c2&&x1>a&&y0<d&&y1>b)return false
  for(const j of order){
   if(j===i)continue
   const p=points[j],rx=p.r*(j===6?2.2:1)-2,ry=p.r-2
   if(x0<p.x+rx&&x1>p.x-rx&&y0<p.y+ry&&y1>p.y-ry)return false
  }
  return true
 }
 const queue=hoverIndex>0?[hoverIndex,...order.filter(i=>i!==hoverIndex)]:order
 for(const i of queue){
  const label=labels[i],{x,y,r}=points[i]
  const hide=!i||x<0||x>w||y<0||y>h
  if(label.hidden!==hide)label.hidden=hide
  if(hide)continue
  const [lw,lh]=uiLabelSizes[i]||[60,32],moon=i===MOON,gap=moon?2:7,side=r*(i===6?2.25:1)+gap+lw/2
  const spots=[[x,y+r+gap],[x,y-r-gap-lh],[x+side,y-lh/2],[x-side,y-lh/2]]
  const earth=points[EARTH]
  let wish=mobile?(x>w*.42?[3,2,0,1]:[2,3,0,1]):[0,1,2,3]
  if(moon)wish=mobile?(earth.x>w*.42?[2,3,1,0]:[3,2,1,0]):y>earth.y?[0,2,3,1]:[1,2,3,0]
  // The usual place wins when it has room to spare; otherwise stay put
  // while the current place still fits, so labels do not flicker.
  const kept=uiLabelSide[i]
  let pick=wish[0]
  if(!clear(i,...spots[pick],lw,lh,kept===pick||kept===undefined?0:5)){
   pick=kept!==undefined&&clear(i,...spots[kept],lw,lh,0)?kept:wish.find(k=>clear(i,...spots[k],lw,lh,0))??wish[0]
  }
  uiLabelSide[i]=pick
  const [cx,ty]=spots[pick]
  placed.push([cx-lw/2+4,ty+6,cx+lw/2-4,ty+lh-6])
  const text=cx.toFixed(1)+'px,'+ty.toFixed(1)+'px'
  if(uiLabelText[i]!==text){
   uiLabelText[i]=text
   label.style.left=cx.toFixed(1)+'px';label.style.top=ty.toFixed(1)+'px'
  }
 }
}
function uiCompare(i){
 const other=i===EARTH?MOON:EARTH,a=uiDiameter[i],b=uiDiameter[other],big=Math.max(a,b)
 const ra=Math.max(1.3,30*a/big),rb=Math.max(1.3,30*b/big),width=2*ra+2*rb+14
 const ratio=uiDiameter[i===EARTH?MOON:i]/uiDiameter[EARTH]
 const amount=ratio>=10?Math.round(ratio)+' průměrů Země':ratio.toFixed(ratio<1?2:1).replace('.',',')+' průměru Země'
 return '<div class="compare"><svg width="'+width.toFixed(1)+'" height="60" aria-hidden="true">'+
  '<circle cx="'+ra.toFixed(1)+'" cy="30" r="'+ra.toFixed(1)+'" fill="'+navTints[i]+'"/>'+
  '<circle cx="'+(2*ra+14+rb).toFixed(1)+'" cy="30" r="'+rb.toFixed(1)+'" fill="'+navTints[other]+'"/></svg>'+
  '<div><strong>'+(i===EARTH?'Měsíc má ':'')+amount+'</strong>'+data[i][0]+' a '+data[other][0]+' ve stejném měřítku</div></div>'
}
let uiClockText=''
function uiClock(){
 const days=time/72,span=Math.abs(days)
 const text=(days<0?'−':'+')+(span<1?Math.round(span*24)+' h':span<730.5?Math.round(span).toLocaleString('cs')+' d':
  (span/365.26).toLocaleString('cs',{maximumFractionDigits:1})+' r')
 if(text!==uiClockText)id('clock').textContent=uiClockText=text
}

function resize(){
 dirty=true
 w=innerWidth;h=innerHeight;mobile=w<=700;dpr=Math.min(devicePixelRatio,Math.sqrt(16777216/(w*h)))
 canvas.width=w*dpr;canvas.height=h*dpr;canvas.style.width=w+'px';canvas.style.height=h+'px';c.scale(dpr,dpr)
 bg=surface(canvas.width,canvas.height);bg.scale(dpr,dpr)
 const ratio=Math.max(w/sky.width,h/sky.height)
 bg.drawImage(sky,(w-sky.width*ratio)/2,(h-sky.height*ratio)/2,sky.width*ratio,sky.height*ratio)
 let seed=93
 const random=()=>((seed=seed*16807%2147483647)/2147483647)
 for(let j=0;j<w*h/250;j++){
  const x=random()*w,y=random()*h,s=.18+random()**6*1.03
  bg.fillStyle=['#ffffff','#bbd5ff','#fff1d2'][j%3];bg.globalAlpha=.22+random()*.72
  if(j%93===0){bg.shadowBlur=9;bg.shadowColor='#9abfff';bg.fillRect(x-3,y,6,.6);bg.fillRect(x,y-3,.6,6)}
  bg.beginPath();bg.arc(x,y,s,0,Math.PI*2);bg.fill();bg.shadowBlur=0
 }
 starBuild()
 camOv.zoom=camOv.target=camDz.zoom=camDz.target=1;dx=dy=0
 cam.from=null;camGhost=null;camStill()
 clearTimeout(maxDetailTimer)
 uiMeasure()
 if(selected>=0)requestDetail()
}
function reset(){
 const now=performance.now()
 camStill();clearTimeout(maxDetailTimer)
 if(selected<0){
  camBegin()
  camOv.zoom=camOv.target=1;dx=dy=0
 }else{
  camDz.target=1
  requestDetail()
  cameraMove={start:now,duration:700,from:turn,to:turn-Math.atan2(Math.sin(turn),Math.cos(turn)),pitch,toPitch:initialPitch[selected]}
  dragUntil=now+155
 }
 dirty=true
}
onresize=resize;resize()
document.fonts?.ready.then(uiMeasure)
function select(i,record=true){
 if(i===selected)return
 const old=selected
 if(i>=0)uiLearned.pick=true
 const focused=panel.contains(document.activeElement)&&document.activeElement.matches(':focus-visible')?document.activeElement:null
 const step=focused?[...document.querySelectorAll('.switch button')].indexOf(focused):-1
 camGhost=old>=0?camSnapshot(old):null
 camBegin()
 cam.prev=old
 if(old>=0)camPose[old]={turn,pitch}
 drag=null;pinchSpan=0;pinchPoints.clear()
 selected=i
 camDz.zoom=camDz.target=1
 turn=starTurn=0;pitch=starPitch=initialPitch[i]??0
 cameraMove=null;camStill();clearTimeout(maxDetailTimer)
 hoverSet(-1);hint();audio.select(i)
 terrainView=uiDetailReady=false
 renderStep=frameDebt=dragUntil=0
 panel.inert=i<0
 id('paths').hidden=id('names').hidden=i>=0
 id('navigator').hidden=i<0
 navButtons.forEach((b,j)=>j===i?b.setAttribute('aria-current','true'):b.removeAttribute('aria-current'))
 document.title=(i<0?'':data[i][0]+' – ')+'Orbita – sluneční soustava'
 if(record)try{history.replaceState(null,'',i<0?location.pathname+location.search:'#'+navSlugs[i])}catch{}
 if(i<0){
  if(focused)id('catalog').focus({preventScroll:true})
  fetchDetail(4096);return
 }
 const [name,type,size,day,year,info]=data[i]
 const [,kind,description,credit,url]=soundInfo[i]
 panel.innerHTML='<button title="Zpět na soustavu" aria-label="Zpět na soustavu" id="back">'+icon('close')+'</button><div class="sheet">'+
 '<span class="kind">'+type+'</span><h1>'+name+'</h1><p>'+info+'</p>'+
 (i===2?'<div class="phases" id="venus"><button class="active">Oblaka</button><button>Povrch</button></div>':'')+
 (i===3?'<div class="phases"><button>Den</button><button>Soumrak</button><button>Noc</button></div>':'')+
 (i===MOON?'<div class="phases"><button>Přivrácená</button><button>Odvrácená</button></div><label class="lunation">Fáze ze Země <strong id="lunarPhase"></strong><input type="range" id="lunarTime" min="0" max="1000" aria-label="Posunout čas simulace podle fáze Měsíce" title="Posunout čas simulace podle fáze Měsíce"></label>':'')+
 uiCompare(i)+
 [['Průměr',size+' km'],['Doba rotace',day],[i===MOON?'Oběh kolem Země':i?'Doba oběhu':'Teplota povrchu',year],...(i===MOON?[['Průměrná vzdálenost','384 400 km']]:[])].map(([k,v])=>'<div class="row">'+k+'<strong>'+v+'</strong></div>').join('')+
 '<div class="ambient"><button id="listen"></button><input id="level" type="range" min="0" max="100" aria-label="Hlasitost zvuků těles" title="Hlasitost zvuků těles"></div>'+
 '<details class="sound-info"><summary>'+kind+'</summary><p>'+description+' <a href="'+url+'" target="_blank" rel="noopener">'+credit+icon('external',14)+'</a></p></details>'+
 '<div class="render-options"><label for="graphics">Grafika</label><select id="graphics" title="Kvalita grafiky"><option value="auto">Automaticky</option><option value="eco">Úsporná</option><option value="max">Maximální</option></select><span id="quality" role="status">…</span></div>'+
 '<div class="switch"><button>‹ &nbsp;'+data[neighbor(i,-1)][0]+'</button><button>'+data[neighbor(i,1)][0]+' &nbsp;›</button></div></div>'
 if(i===MOON){
  lunarControls()
  id('lunarTime').oninput=e=>{
   const change=e.target.valueAsNumber/1000*circle-elongation()
   time+=Math.atan2(Math.sin(change),Math.cos(change))*72*lunarCycle/circle
   dirty=true
  }
 }
 audio.bind(id('listen'),id('level'),icon)
 id('graphics').value=graphics
 id('graphics').onchange=e=>{
  graphics=e.target.value
  try{localStorage.setItem('orbita.graphics',graphics)}catch{}
  renderStep=frameDebt=0
  dirty=true
  requestDetail(true)
 }
 requestDetail(true)
 const buttons=document.querySelectorAll('.phases button')
 buttons.forEach((b,index)=>b.onclick=()=>{
  if(i===EARTH||i===MOON){phase(index);return}
  buttons.forEach(other=>other.classList.toggle('active',other===b))
  terrainView=index===1
  uiDetailReady=false
  requestDetail(true)
 })
 panel.scrollTop=0;id('back').onclick=()=>select(-1)
 $('.switch button').onclick=()=>select(neighbor(i,-1));$('.switch button:last-child').onclick=()=>select(neighbor(i,1))
 if(focused)(step<0?id('back'):document.querySelectorAll('.switch button')[step]).focus({preventScroll:true})
}
// Each hint leaves once the gesture it describes has been used.
const uiLearned={pick:false,orbit:false}
function hint(){
 const pick=selected<0
 id('hint').hidden=pick?uiLearned.pick:uiLearned.orbit
 id('hint').innerHTML=icon('mouse')+(pick?'Kliknutím na těleso zobrazíte detail':'Tažením obletíte těleso')
}
let last=0
document.addEventListener('visibilitychange',()=>{last=0})
function frame(now){
 requestAnimationFrame(frame)
 const fast=accelerated()&&selected>=0
 if(now-last<(fast||uiActive||cam.from?15:30))return
 const elapsed=now-last,ms=last?Math.min(100,elapsed):0
 const dt=last?Math.min(1,elapsed/1000):0;last=now
 const gliding=camGlide(ms)
 const turning=!!cameraMove
 moveCamera(now)
 const flying=!!cam.from
 const fresh=fast&&uiDetailReady&&!uiReduced.matches&&now-uiFreshDetail<340
 const interacting=!!drag||now<dragUntil||turning||gliding
 const moving=flying||turning
 budget(fast,elapsed,moving||fresh)
 const state=[time,camOv.zoom,camDz.zoom,turn,pitch,dx,dy,showPaths,showNames,selected,interacting,hoverIndex].join(',')
 if(paused&&!moving&&!gliding&&!fresh&&!uiActive&&!dirty&&previousState===state)return
 dirty=uiActive=false
 if(!paused)time+=dt*rates[speed]
 uiClock()
 if(selected===MOON)lunarControls()
 if(selected===3)document.querySelectorAll('.phases button').forEach((b,index)=>b.classList.toggle('active',Math.cos(turn+baseLight[3]-index*Math.PI/2)>.93))
 camWorld()
 camUpdate(now)
 const view=cam.view,travel=!!cam.from
 c.globalAlpha=1
 c.drawImage(bg.canvas,0,0,w,h)
 starDraw(view)
 // Orbits and neighbouring bodies stay for the first half of a flight.
 const company=selected<0||travel&&cam.k<.5
 uiContext=camFade(uiContext,company?1:0,ms,now<uiSlow?520:150)
 uiLabels=camFade(uiLabels,selected<0&&showNames&&!(travel&&(cam.prev>=0||now<uiSlow)&&cam.k<.6)?1:0,ms,now<uiSlow?420:130)
 for(const i of order){
  const p=camWorldPoints[i]
  points[i]={x:p.x*view.s+view.x,y:p.y*view.s+view.y,r:p.r*view.s}
 }
 // Beside Earth the Moon follows the phase geometry of Earth's shader.
 const near=camAmount(EARTH),earth=points[EARTH],moon=points[MOON]
 moon.orbit=camWorldPoints[MOON].D*view.s
 moon.behind=false
 if(near>0){
  const pose=selected===EARTH?{turn,pitch}:camPose[EARTH]
  const a=baseLight[EARTH]+pose.turn+elongation()
  const tilt=-.21,x=-Math.sin(a),y=-Math.cos(a)*Math.sin(pose.pitch)
  const d=earth.r*(mobile?1.6:1.72)
  moon.x+=(earth.x+d*(x*Math.cos(tilt)-y*Math.sin(tilt))-moon.x)*near
  moon.y+=(earth.y+d*(x*Math.sin(tilt)+y*Math.cos(tilt))-moon.y)*near
  moon.behind=near>.5&&Math.cos(a)<0
 }
 const span=Math.max(w,h)
 for(const i of order){
  const stay=i===selected||(i===MOON&&selected===EARTH)||(company&&points[i].r<span*.9)
  camSeen[i]=camFade(camSeen[i],stay?1:0,ms,i===selected?90:140)
 }
 const {L,X,Y,b}=camLayout,sunX=X*view.s+view.x,sunY=Y*view.s+view.y
 if(uiContext>.01&&!mobile){
  c.save()
  c.translate(sunX,sunY);c.scale(1,.49);c.rotate(time*.001);c.globalAlpha=uiContext*clampTo(0,1,(6-view.s)/3)
  const diameter=L*view.s*1800/1740
  c.drawImage(belt.canvas,-diameter/2,-diameter/2,diameter,diameter)
  c.restore()
 }
 if(uiContext>.01&&showPaths){
  c.lineWidth=.85
  for(let i=1;i<MOON;i++){
   const p=camWorldPoints[i],D=p.D*view.s,rx=mobile?D*b:D,ry=mobile?D:D*b
   if(rx>60000)continue
   c.beginPath();c.ellipse(sunX,sunY,rx,ry,0,0,circle)
   c.strokeStyle='rgba(190,207,235,'+((i===hoverIndex?.5:.15)*uiContext)+')';c.stroke()
   if(!c.createConicGradient)continue
   // A fading arc behind each planet shows the direction of travel.
   const at=points[i],angle=Math.atan2(at.y-sunY,at.x-sunX),trail=c.createConicGradient(angle,sunX,sunY)
   const head='rgba(255,226,186,'+(.5*uiContext)+')',tail='rgba(255,226,186,0)'
   const from=mobile?Math.PI/2-p.a:p.a-1.9
   if(mobile){trail.addColorStop(0,head);trail.addColorStop(.3,tail);trail.addColorStop(1,tail)}
   else{trail.addColorStop(0,tail);trail.addColorStop(.7,tail);trail.addColorStop(1,head)}
   c.beginPath();c.ellipse(sunX,sunY,rx,ry,0,from,from+1.9)
   c.strokeStyle=trail;c.lineWidth=1.25;c.stroke();c.lineWidth=.85
  }
  c.beginPath();c.ellipse(earth.x,earth.y,moon.orbit,moon.orbit*.76,0,0,circle)
  c.strokeStyle='rgba(190,207,235,'+((hoverIndex===MOON?.55:.3)*uiContext*(1-near))+')';c.stroke()
 }
 const box=id('labels'),shown=uiLabels>.01
 if(box.hidden===shown)box.hidden=!shown
 if(shown){
  box.style.opacity=uiLabels.toFixed(2)
  box.style.visibility=uiLabels<.5?'hidden':''
  uiPlaceLabels()
 }
 const distant=camAmount(MOON)
 function paint(i){
  const {x,y,r}=points[i]
  const opacity=camSeen[i]
  if(opacity<.006||r<1||x+2.5*r<0||y+2*r<0||x-2.5*r>w||y-2*r>h)return
  const held=i===selected,escort=i===MOON&&near>0
  const swing=held||escort&&selected===EARTH?turn:0
  const spin=i===MOON?0:time*circle/3*(1/hours[i]-1/(years[i]*24))
  let lon=initialLon[i]+swing-spin,light=baseLight[i]+swing,lean=held?pitch:initialPitch[i]
  if(i===MOON){
   const pose=selected===EARTH?{turn,pitch}:camPose[EARTH],mine=held?{turn,pitch}:camPose[MOON]
   const beside=baseLight[EARTH]+(near<1?camAngle(0,pose.turn,near):pose.turn)
   const own=mine.turn
   light=camAngle(beside,elongation()-Math.PI+own,distant)
   lon=camAngle(beside+elongation()-Math.PI,initialLon[MOON]+own,distant)
   const base=initialPitch[MOON]+(pose.pitch-initialPitch[MOON])*near
   lean=base+(mine.pitch-base)*distant
  }
  camPainted[i]={lon,pitch:lean,light}
  const ghost=camGhost?.i===i&&travel?camGhost:null
  const cover=ghost?clampTo(0,1,(r/ghost.r-.28)/.34)*clampTo(0,1,(1-cam.k)*4):0
  let events=null
  if(cover<.99){
   const cropped=held||travel&&(x<r||y<r||x+r>w||y+r>h)
   // Limit resampling cost during camera transitions and pointer movement.
   const resolution=renderResolution(i,r,x,y,fast,travel,interacting)
   // The first detailed frames fade in over the preview they replace.
   const rest=held&&fresh?clampTo(0,1,1-(now-uiFreshDetail)/340):0
   const options={opacity,detail:held,moving:travel,dpr,preview:rest*rest}
   events=draw(c,i,maps[i],x,y,r,lon,lean,time,Math.min(dpr,resolution/(2*r)),light,cropped?[w,h,dpr]:null,options)
  }
  if(ghost&&cover>0){
   const side=2*ghost.reach*r
   c.globalAlpha=opacity*cover
   c.drawImage(ghost.canvas,x-side/2,y-side/2,side,side)
   c.globalAlpha=1
  }
  if(i===hoverIndex&&selected<0){
   c.beginPath();c.arc(x,y,i===6?r*2.36:r+Math.max(5,r*.12),0,circle)
   c.strokeStyle='rgba(255,201,143,.75)';c.lineWidth=1;c.stroke()
  }
  if(held)audio.update(baseLight[i]+swing,events)
 }
 for(const i of order){
  if(moon.behind&&i===EARTH)paint(MOON)
  if(i!==MOON||!moon.behind)paint(i)
 }
 if(!travel)camGhost=null
 if(travel||fresh)uiActive=true
 // A settled frame is kept until something visible changes.
 previousState=uiActive?'':state
 if(!document.body.classList.contains('ready'))document.body.classList.add('ready')
}
function hit(x,y){
 const moon=points[MOON],earth=points[EARTH]
 if(!moon)return -1
 if(moon.r>0&&camSeen[MOON]>.5&&Math.hypot(x-moon.x,y-moon.y)<Math.max(14,moon.r)){
  if(!moon.behind||Math.hypot(x-earth.x,y-earth.y)>earth.r)return MOON
 }
 if(selected>=0)return -1
 return points.findIndex((p,i)=>Math.hypot(x-p.x,y-p.y)<Math.max(18,p.r*(i===6?1.7:1.08)))
}
const pinchPoints=new Map()
let pinchSpan=0
function pinchEnd(e){
 pinchPoints.delete(e.pointerId)
 if(!pinchSpan)return false
 pinchSpan=0
 // The finger that stays must not turn into a click or a sudden jump.
 const [p]=pinchPoints.values()
 drag=p?{x:p.x,y:p.y,dx,dy,turn,pitch,t:performance.now(),vx:0,vy:0,held:true}:null
 return true
}
canvas.onpointerdown=e=>{
 cameraMove=null;camStill()
 canvas.setPointerCapture(e.pointerId)
 pinchPoints.set(e.pointerId,{x:e.clientX,y:e.clientY})
 if(pinchPoints.size===2){
  const [a,b]=pinchPoints.values()
  pinchSpan=Math.hypot(a.x-b.x,a.y-b.y)||1
  drag=null
 }else if(pinchPoints.size===1)drag={x:e.clientX,y:e.clientY,dx,dy,turn,pitch,t:performance.now(),vx:0,vy:0}
}
canvas.onpointermove=e=>{
 const x=e.clientX,y=e.clientY
 if(pinchPoints.has(e.pointerId))pinchPoints.set(e.pointerId,{x,y})
 if(pinchSpan&&pinchPoints.size>1){
  const [a,b]=pinchPoints.values(),d=Math.hypot(a.x-b.x,a.y-b.y)||1
  scale(d/pinchSpan,(a.x+b.x)/2,(a.y+b.y)/2,true)
  pinchSpan=d
  return
 }
 const over=drag||e.pointerType!=='mouse'||cam.from?-1:hit(x,y)
 hoverSet(selected<0?over:-1)
 canvas.style.cursor=drag?'grabbing':over>=0?'pointer':'grab'
 if(!drag)return
 const a=x-drag.x,b=y-drag.y,now=performance.now(),span=Math.max(1,now-drag.t)
 if(Math.hypot(a,b)>=6)drag.moved=true
 let vx,vy
 if(selected<0){
  vx=(drag.dx+a-dx)/span;vy=(drag.dy+b-dy)/span
  dx=drag.dx+a;dy=drag.dy+b
 }else{
  const radius=Math.max(40,points[selected].r)
  const nextTurn=drag.turn-1.42*a/radius,nextPitch=clampTo(-1.54,1.54,drag.pitch-1.25*b/radius)
  vx=(nextTurn-turn)/span;vy=(nextPitch-pitch)/span
  turn=nextTurn;pitch=nextPitch
  if(drag.moved&&!uiLearned.orbit){uiLearned.orbit=true;hint()}
 }
 drag.vx=.45*drag.vx+.55*vx;drag.vy=.45*drag.vy+.55*vy;drag.t=now
}
canvas.onpointerleave=()=>hoverSet(-1)
canvas.onpointercancel=e=>{if(!pinchEnd(e))drag=null}
canvas.onpointerup=e=>{
 dirty=true
 if(pinchEnd(e))return
 if(drag&&!drag.moved&&!drag.held&&(selected<0||selected===EARTH)){
  const i=hit(e.clientX,e.clientY)
  if(i>=0)select(i)
 }else if(drag?.moved&&!uiReduced.matches&&performance.now()-drag.t<90){
  const spin=selected>=0,limit=spin?.012:3
  camCoast={spin,vx:clampTo(-limit,limit,drag.vx),vy:clampTo(-limit,limit,drag.vy)}
 }
 drag=null
}
function scale(f,x=w/2,y=h/2,direct=false){
 if(selected<0){
  camOv.ax=x;camOv.ay=y
  camOv.target=clampTo(.6,3,camOv.target*f)
  if(direct)camZoomTo(camOv.target)
 }else{
  camDz.target=clampTo(.6,accelerated()?8:5,camDz.target*f)
  if(direct)camDz.zoom=camDz.target
  dragUntil=performance.now()+155;requestDetail()
 }
 dirty=true
}
canvas.addEventListener('wheel',e=>{
 e.preventDefault()
 const pixels=e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?h:1)
 scale(Math.exp(-clampTo(-180,180,pixels*(e.ctrlKey?6:1))*.0016),e.clientX,e.clientY)
},{passive:false})
id('plus').onclick=()=>scale(1.3);id('minus').onclick=()=>scale(1/1.3)
id('reset').onclick=reset
id('paths').onclick=e=>{showPaths=e.currentTarget.classList.toggle('on');e.currentTarget.setAttribute('aria-pressed',showPaths);dirty=true}
id('names').onclick=e=>{showNames=e.currentTarget.classList.toggle('on');e.currentTarget.setAttribute('aria-pressed',showNames);dirty=true}
function rate(n){
 speed=Math.min(rates.length-1,Math.max(0,n))
 id('rate').textContent=rates[speed].toLocaleString('cs')+'×'
}
id('slow').onclick=()=>rate(speed-1);id('fast').onclick=()=>rate(speed+1)
function uiPlayLabel(){
 const text=paused?'Spustit':'Pozastavit'
 id('play').title=text;id('play').setAttribute('aria-label',text)
}
uiPlayLabel()
id('play').onclick=()=>{
 paused=!paused;id('play').innerHTML=icon(paused?'start':'play');uiPlayLabel()
}
id('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
if(!document.fullscreenEnabled)id('full').hidden=true
id('close').onclick=()=>dialog.close()
let uiThumbs
id('catalog').onclick=()=>{
 dialog.className='shelf'
 $('section').innerHTML='<h2>Katalog těles</h2><div class="grid"></div>'
 uiThumbs??=order.map(i=>{
  const g=surface(172,124)
  draw(g,i,maps[i],86,62,i===6?36:51,initialLon[i],initialPitch[i],0,1,i===MOON?-.48:.94,null,{detail:false,dpr:2})
  return g.canvas
 })
 order.forEach((i,j)=>{
  const b=document.createElement('button'),kind=document.createElement('small')
  kind.textContent=data[i][1].replace('Přirozená družice','Družice')
  b.append(uiThumbs[j],data[i][0],kind);b.onclick=()=>{dialog.close();select(i)}
  $('.grid').append(b)
 })
 dialog.showModal()
}
id('help').onclick=()=>{
 const out=icon('external',14)
 dialog.className='wide'
 $('section').innerHTML='<h2>Nápověda</h2>'+
 '<dl class="keys"><dt>Kliknutí na těleso</dt><dd>Otevře Slunce, planetu nebo Měsíc. Měsíc otevřete také z karty Země.</dd>'+
 '<dt>Tažení</dt><dd>V přehledu posouvá soustavu, v detailu mění pohled na těleso.</dd>'+
 '<dt>Kolečko, dva prsty, + a −</dt><dd>Mění přiblížení.</dd>'+
 '<dt><kbd>Mezerník</kbd></dt><dd>Zastaví a spustí čas.</dd>'+
 '<dt><kbd>←</kbd> <kbd>→</kbd></dt><dd>Přepínají tělesa.</dd>'+
 '<dt><kbd>Esc</kbd></dt><dd>Vrátí vás do přehledu.</dd>'+
 '<dt>Dvojité šipky</dt><dd>Mění rychlost animace.</dd></dl>'+
 '<h3>Simulace</h3><p>Při 1× odpovídá sekunda 20 minutám. Zemský den tedy trvá 72 sekund. Údaj vedle rychlosti ukazuje, o kolik se simulovaný čas posunul od spuštění. Posuvník měsíčních fází mění čas celé simulace. Vzdálenost Měsíce od Země jsme pro přehlednost zkrátili. Výchozí polohy, vzdálenosti, velikosti a sluneční aktivita jsou ilustrační.</p>'+
 '<p>V detailu Země zkuste volbu Noc. Světla měst se objevují za soumraku. V detailu Venuše můžete přepínat mezi oblačností a povrchem.</p>'+
 '<h3>Grafika</h3><p>Automatická kvalita při přiblížení načte jemnější vrstvy a při poklesu výkonu sníží rozlišení vykreslování. Úsporná kvalita omezuje rozlišení map na 4K. Maximální kvalita načte největší mapy povolené zařízením. Číslo u mapy udává šířku zdroje, vrstva 8K je dopočítaná oblačnost nebo sluneční granulace. Při velkém přiblížení WebGL 2 dopočítává ještě jemnější detaily.</p>'+
 '<h3>Zvuk a hudba</h3><p>Notou ovládáte hudbu. Šipka vedle názvu přepíná mezi skladbami Zenit a Perigeum. Reproduktor zapíná volitelné zvuky těles. V kartě tělesa také můžete spustit zvuk a nastavit jeho hlasitost. Na Zemi se při přechodu do noci mění zvuky pobřeží. Pod přehrávačem najdete původ zvuku. Na Marsu uslyšíte úryvek filtrované nahrávky NASA/JPL-Caltech z mikrofonu Perseverance. U Měsíce uslyšíte zrychlený záznam ze seismometru mise Apollo 12. U ostatních těles vycházejí zvuky z popisů měření, která jsme volně převedli do slyšitelné podoby. Používají také violoncella a zvony z VSCO 2 CE.</p>'+
 '<details><summary>Zdroje a autoři</summary>'+
 '<p>Mapy povrchů, mraků a nočního osvětlení poskytl <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noopener">Solar System Scope</a> pod licencí <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Doplnili jsme stínování, odlesky, pohyb oblačnosti a záři měst.</p>'+
 '<p>Pozemské nahrávky pocházejí z <a href="https://github.com/rafaelmardojai/blanket/blob/master/SOUNDS_LICENSING.md" target="_blank" rel="noopener">knihovny Blanket</a>. Pro pobřeží jsme upravili a smíchali nahrávku <a href="https://freesound.org/people/Luftrum/sounds/48412/" target="_blank" rel="noopener">oceanwavescrushing.wav od Luftruma</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>), kterou pro Blanket upravil Porrumentzio.</p>'+
 '<p>Zenit vznikl z nahrávek klavíru, varhan, harmonia, harfy, smyčců, dřevěných dechů, žesťů a bicích. Nahrávky orchestru a varhan pocházejí z <a href="https://github.com/sgossner/VSCO-2-CE" target="_blank" rel="noopener">VSCO 2 CE</a>. Další bicí nahrál Vincent Sermone (<a href="https://github.com/michaelwillis/tchimera-drum-kit" target="_blank" rel="noopener">Tchimera Drum Kit</a>). Ve skladbách zaznívají také upravené nahrávky nástrojů z knihovny <a href="https://github.com/nbrosowsky/tonejs-instruments" target="_blank" rel="noopener">Tonejs Instruments</a> od Nicholause P. Brosowského (<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>).</p>'+
 '<p>Písma <a href="https://github.com/productiontype/Newsreader" target="_blank" rel="noopener">Newsreader</a> a <a href="https://github.com/marcologous/hanken-grotesk" target="_blank" rel="noopener">Hanken Grotesk</a> používáme pod licencí <a href="https://openfontlicense.org/" target="_blank" rel="noopener">SIL Open Font License 1.1</a>.</p></details>'+
 '<p class="edition">Orbita '+VERSION+' · <a href="https://science.nasa.gov/solar-system/" target="_blank" rel="noopener">Více o soustavě na webu NASA'+out+'</a></p>'
 dialog.showModal()
}
onkeydown=e=>{
 if(dialog.open||e.ctrlKey||e.metaKey||e.altKey)return
 if(e.key!=='Escape'&&e.target?.matches?.('input,select,button,summary,a')&&(e.code==='Space'||e.target.matches('input,select')))return
 if(e.key==='Escape'&&selected>=0)select(-1)
 if(e.key==='ArrowRight')select(neighbor(selected,1))
 if(e.key==='ArrowLeft')select(neighbor(selected,-1))
 if(e.code==='Space'){e.preventDefault();id('play').click()}
}
// A link such as #zeme opens that body directly.
const navFromHash=()=>navSlugs.indexOf(location.hash.slice(1).toLowerCase())
addEventListener('hashchange',()=>select(navFromHash(),false))
camWorld()
if(navFromHash()>=0){
 select(navFromHash(),false)
 cam.from=null
 uiContext=0;camSeen.fill(0);camSeen[selected]=1
}else if(!uiReduced.matches){
 // Open close to the inner planets and pull back to the whole system.
 const s=mobile?1.9:2.3,x=mobile?w*.42:w*.2,y=mobile?h*.2:h*.5
 cam.view={s,x:w/2-x*s,y:h/2-y*s}
 camBegin(2100)
 uiSlow=performance.now()+2300
}else uiContext=uiLabels=1
hint();requestAnimationFrame(frame)
