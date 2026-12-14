import {soundtrack,soundInfo} from './audio.js'
import data from './data.js'
import {load,draw,surface,inspect,accelerated} from './render.js'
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
 mouse:'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0zM12 7v4'
}
const icon=k=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(k==='play'?3:1.65)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg>'
document.querySelectorAll('button').forEach(b=>b.innerHTML=icon(b.id)+b.innerHTML)
const audio=soundtrack(id('music'),id('sound'),id('skip'),id('track'))
function enableAudio(e){
 if(!e.target.closest?.('#music,#sound,#skip,#graphics,.ambient,.sound-info'))audio.unlock()
}
document.addEventListener('click',enableAudio,true)
document.addEventListener('keydown',enableAudio,true)
const [maps,sky,night,cloud]=await Promise.all([Promise.all(data.map((_,i)=>load(i))),load('sky'),load('earth_nightmap'),load('earth_clouds')])
maps[3]={day:maps[3],night,cloud}
// One animation second represents 20 simulated minutes at 1×.
const hours=[609.12,1407.6,-5832,23.934,24.623,9.925,10.7,-17.24,16.11]
const years=[Infinity,88,224.7,365.26,687,4332.6,10759,30687,60190]
const initialPitch=[0,0,-.08,-.51,0,-.06,-.31,-.17,-.18,0]
const baseLight=[0,.92,.82,1.37,1,.85,.86,.92,.94,0]
const initialLon=[0,0,0,.33,.15,-.52,0,0,-.15,0]
const EARTH=3,MOON=9
const order=[0,1,2,EARTH,MOON,4,5,6,7,8]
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
function lunarView(earth,detail,unit){
 // Relative distances are compressed to keep the pair in the viewport.
 if(!detail){
  const a=-1.24+(mobile?-1:1)*time*circle/(72*lunarOrbit)
  const d=Math.max(earth.r*2.08,unit*.053*zoom)
  return {x:earth.x+Math.cos(a)*d,y:earth.y+Math.sin(a)*d*.76,r:earth.r*.273,orbit:d}
 }
 // Project into the same tilted reference frame used by Earth's shader.
 const a=baseLight[EARTH]+turn+elongation()
 const tilt=-.21,x=-Math.sin(a),y=-Math.cos(a)*Math.sin(pitch)
 const d=earth.r*(mobile?1.6:1.72)
 return {x:earth.x+d*(x*Math.cos(tilt)-y*Math.sin(tilt)),
         y:earth.y+d*(x*Math.sin(tilt)+y*Math.cos(tilt)),
         r:earth.r*.273,behind:Math.cos(a)<0}
}
let cameraMove
function phase(index){
 const side=Math.sin(baseLight[3]+turn)<0?-1:1
 const angle=selected===MOON?index*Math.PI:[0,side*Math.PI/2,Math.PI][index]-baseLight[3]
 const delta=angle-turn
 cameraMove={start:performance.now(),from:turn,to:turn+Math.atan2(Math.sin(delta),Math.cos(delta)),pitch}
}
function moveCamera(now){
 if(!cameraMove)return
 const m=cameraMove,t=Math.min(1,Math.max(0,(now-m.start)/920)),k=t*t*(3-2*t)
 turn=m.from+(m.to-m.from)*k
 pitch=m.pitch+((selected===MOON?0:-.37)-m.pitch)*k
 if(t===1)cameraMove=null
}
let w,h,dpr,bg,mobile,selected=-1,zoom=1,dx=0,dy=0,time=0,speed=2,paused=false,drag,turn=0,pitch=0,showPaths=true,showNames=true,transition=0,from=[]
const rates=[.1,.5,1,2,5,10,50],points=[]
const labels=data.map(([name],i)=>{
 const b=document.createElement('button');b.textContent=name;if(i===MOON)b.className='moon';b.onclick=()=>select(i);id('labels').append(b);return b
})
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
  id('quality').textContent=width?'Mapa '+width/1024+'K'+(layer?' + vrstva '+layer/1024+'K':''):'Náhled'
 },terrainView,size)
}
function requestDetail(reset=false){
 clearTimeout(maxDetailTimer)
 const diameter=Math.min(w*(mobile?.68:.412),h*(mobile?.348:.64))*zoom*dpr*(selected===6?.63:1)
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
 if(i===MOON&&selected!==MOON)return 330
 if(moving)return 420
 if(i!==selected)return i===0?620:400
 const width=Math.max(1,Math.min(w,x+r)-Math.max(0,x-r))
 const height=Math.max(1,Math.min(h,y+r)-Math.max(0,y-r))
 const pixels=width*height*dpr*dpr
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

function resize(){
 dirty=true
 w=innerWidth;h=innerHeight;mobile=w<=700;dpr=Math.min(devicePixelRatio,Math.sqrt(16777216/(w*h)))
 canvas.width=w*dpr;canvas.height=h*dpr;canvas.style.width=w+'px';canvas.style.height=h+'px';c.scale(dpr,dpr)
 bg=surface(canvas.width,canvas.height);bg.scale(dpr,dpr)
 const ratio=Math.max(w/sky.width,h/sky.height)
 bg.drawImage(sky,(w-sky.width*ratio)/2,(h-sky.height*ratio)/2,sky.width*ratio,sky.height*ratio)
 let seed=93
 const random=()=>((seed=seed*16807%2147483647)/2147483647)
 for(let j=0;j<w*h/170;j++){
  const x=random()*w,y=random()*h,s=.18+random()**6*1.03
  bg.fillStyle=['#ffffff','#bbd5ff','#fff1d2'][j%3];bg.globalAlpha=.22+random()*.72
  if(j%93===0){bg.shadowBlur=9;bg.shadowColor='#9abfff';bg.fillRect(x-3,y,6,.6);bg.fillRect(x,y-3,.6,6)}
  bg.beginPath();bg.arc(x,y,s,0,Math.PI*2);bg.fill();bg.shadowBlur=0
 }
 reset()
 if(selected>=0)requestDetail()
}
function reset(){zoom=1;dx=dy=turn=0;pitch=initialPitch[selected]??0;cameraMove=null;clearTimeout(maxDetailTimer)}
onresize=resize;resize()
function select(i){
 from=points.map(p=>({...p}));transition=performance.now()
 selected=i;reset();hint();audio.select(i)
 dirty=true
 terrainView=false
 renderStep=frameDebt=dragUntil=0
 panel.hidden=i<0
 id('paths').hidden=id('names').hidden=i>=0
 id('labels').hidden=i>=0
 if(i<0){fetchDetail(4096);return}
 const [name,type,size,day,year,info]=data[i]
 const [,kind,description,credit,url]=soundInfo[i]
 panel.innerHTML='<button title="Zpět na soustavu" id="back">'+icon('close')+'</button><small>'+type+'</small><h1>'+name+'</h1>'+
 '<div class="render-options"><select id="graphics" aria-label="Kvalita grafiky" title="Kvalita grafiky"><option value="auto">Automaticky</option><option value="eco">Úsporná</option><option value="max">Maximální</option></select><span id="quality">…</span></div><p>'+info+'</p>'+
 (i===2?'<div class="phases" id="venus"><button class="active">Oblaka</button><button>Povrch</button></div>':'')+
 (i===3?'<div class="phases"><button>Den</button><button>Soumrak</button><button>Noc</button></div>':'')+
 (i===MOON?'<div class="phases"><button>Přivrácená</button><button>Odvrácená</button></div><label class="lunation">Fáze ze Země <strong id="lunarPhase"></strong><input type="range" id="lunarTime" min="0" max="1000" aria-label="Posunout čas simulace podle fáze Měsíce" title="Posunout čas simulace podle fáze Měsíce"></label>':'')+
 '<div class="ambient"><button id="listen"></button><input id="level" type="range" min="0" max="100" aria-label="Hlasitost zvuků těles" title="Hlasitost zvuků těles"></div>'+
 '<details class="sound-info"><summary>'+kind+'</summary><p>'+description+' <a href="'+url+'" target="_blank" rel="noopener">'+credit+' ↗</a></p></details>'+
 [['Průměr',size+' km'],['Doba rotace',day],[i===MOON?'Oběh kolem Země':i?'Doba oběhu':'Teplota povrchu',year],...(i===MOON?[['Průměrná vzdálenost','384 400 km']]:[])].map(([k,v])=>'<div class="row">'+k+'<strong>'+v+'</strong></div>').join('')+
 '<div class="switch"><button>‹ &nbsp;'+data[neighbor(i,-1)][0]+'</button><button>'+data[neighbor(i,1)][0]+' &nbsp;›</button></div>'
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
  requestDetail(true)
 })
 panel.scrollTop=0;id('back').onclick=()=>select(-1)
 $('.switch button').onclick=()=>select(neighbor(i,-1));$('.switch button:last-child').onclick=()=>select(neighbor(i,1))
}
const hint=()=>id('hint').innerHTML=icon('mouse')+(selected<0?'Kliknutím na těleso zobrazíte detail':'Tažením obletíte těleso')
let last=0
document.addEventListener('visibilitychange',()=>{last=0})
function frame(now){
 requestAnimationFrame(frame)
 const fast=accelerated()&&selected>=0
 if(now-last<(fast?15:30))return
 const elapsed=now-last
 const dt=last?Math.min(1,elapsed/1000):0;last=now
 const interacting=!!drag||now<dragUntil||!!cameraMove
 const moving=now-transition<620||!!cameraMove
 budget(fast,elapsed,moving)
 if(paused&&!moving){
  const state=[time,zoom,turn,pitch,dx,dy,showPaths,showNames,selected,interacting].join(',')
  if(!dirty&&previousState===state)return
  previousState=state
 }else previousState=''
 dirty=false
 if(!paused)time+=dt*rates[speed]
 moveCamera(now)
 if(selected===MOON)lunarControls()
 if(selected===3)document.querySelectorAll('.phases button').forEach((b,index)=>b.classList.toggle('active',Math.cos(turn+baseLight[3]-index*Math.PI/2)>.93))
 c.drawImage(bg.canvas,0,0,w,h)
 const detail=selected>=0,L=mobile?h:w,X=mobile?w*.39:-.017*w,Y=mobile?h*.115:h*.507
 const unit=Math.min(L,(mobile?w:h)*1.95),k=1-(1-Math.min(1,(now-transition)/580))**3
 const px=x=>w/2+(x-w/2)*zoom+dx,py=y=>h/2+(y-h/2)*zoom+dy
 const radii=[.146,.012,.021,.024,.016,.058,.045,.026,.025]
 const dist=mobile?[0,.122,.201,.28,.37,.481,.607,.715,.782]:[0,.201,.276,.366,.451,.563,.74,.875,.961]
 const angles=mobile?[0,.48,-.38,.35,-.24,.18,-.16,.19,-.085]:[0,.27,-.23,.093,-.206,-.12,.122,-.158,-.216]
 let earthTarget
 data.forEach((_,i)=>{
  if(i===MOON){
   const companion=!detail||selected===EARTH
   const target=companion?lunarView(earthTarget,detail,unit):{
    x:w*(mobile?.5:.294),y:h*(mobile?.285:.49),
    r:selected===MOON?Math.min(w*(mobile?.34:.206),h*(mobile?.174:.32))*zoom:0}
   const old=from[i]
   if(k<1&&old)for(const key of ['x','y','r'])target[key]=old[key]+(target[key]-old[key])*k
   points[i]=target
   return
  }
  let a=angles[i]+time*2*Math.PI/(72*years[i])
  const D=L*dist[i],b=mobile?.51:.49
  if(i&&showPaths&&!detail){
   c.beginPath();c.ellipse(px(X),py(Y),D*zoom*(mobile?b:1),D*zoom*(mobile?1:b),0,0,Math.PI*2)
   c.strokeStyle='rgba(190,207,235,'+(.24*k)+')';c.lineWidth=.85;c.stroke()
  }
  let x=px(X+D*(mobile?b*Math.sin(a):Math.cos(a))),y=py(Y+D*(mobile?Math.cos(a):b*Math.sin(a)))
  let r=unit*radii[i]*zoom
  if(mobile&&!i)r=h*.059*zoom
  if(detail){
   x=w*(mobile?.5:.294);y=h*(mobile?.285:.49)
   r=i===selected?Math.min(w*(mobile?.34:.206),h*(mobile?.174:.32))*zoom*(i===6?.63:1):0
  }
  if(i===EARTH)earthTarget={x,y,r}
  const old=from[i]
  if(k<1&&old){x=old.x+(x-old.x)*k;y=old.y+(y-old.y)*k;r=old.r+(r-old.r)*k}
  points[i]={x,y,r}
 })
 if(!detail&&!mobile){
  c.save()
  c.translate(px(X),py(Y));c.scale(1,.49);c.rotate(time*.001);c.globalAlpha=k
  const diameter=L*zoom*1800/1740
  c.drawImage(belt.canvas,-diameter/2,-diameter/2,diameter,diameter)
  c.restore()
 }
 if(!detail&&showPaths){
  const {x,y}=points[EARTH],d=points[MOON].orbit
  c.beginPath();c.ellipse(x,y,d,d*.76,0,0,circle)
  c.strokeStyle='rgba(190,207,235,'+(.34*k)+')';c.lineWidth=.85;c.stroke()
 }
 function paint(i){
  const {x,y,r}=points[i]
  const label=labels[i]
  label.hidden=!showNames||k<1||!i||x<0||x>w||y<0||y>h
  if(!label.hidden&&i===MOON){
   const dy=y-points[EARTH].y
   const side=mobile?(points[EARTH].x>w*.42?1:-1):0
   label.style.left=(mobile?x+side*54:x+(dy>0?(x>points[EARTH].x?35:-35):0))+'px'
   label.style.top=(mobile?y-15:dy>0?y+r+4:y-r-34)+'px'
  }else if(!label.hidden){
   label.style.left=(mobile?x+(x>w*.42?-1:1)*(r*(i===6?2:1)+46):x)+'px'
   label.style.top=(mobile?y-16:y+r+9)+'px'
  }
  if(r<1||x+2.5*r<0||y+2*r<0||x-2.5*r>w||y-2*r>h)return
  const view=detail?turn:0
  const spin=i===MOON?0:time*2*Math.PI/3*(1/hours[i]-1/(years[i]*24))
  // Limit resampling cost during camera transitions and pointer movement.
  const resolution=renderResolution(i,r,x,y,fast,k<1,interacting)
  let lon=initialLon[i]+view-spin,light=baseLight[i]+view
  if(i===MOON){
   if(selected===MOON)light=elongation()-Math.PI+turn
   else{
    light=baseLight[EARTH]+view
    lon=light+elongation()-Math.PI
   }
  }
  const events=draw(c,i,maps[i],x,y,r,lon,detail?pitch:initialPitch[i],time,Math.min(dpr,resolution/(2*r)),light,detail?[w,h,dpr]:null)
  if(detail&&selected===i)audio.update(baseLight[i]+view,events)
 }
 for(const i of order){
  if(points[MOON].behind&&i===EARTH)paint(MOON)
  if(i!==MOON||!points[MOON].behind)paint(i)
 }
}
hint();requestAnimationFrame(frame)
function hit(x,y){
 const moon=points[MOON],earth=points[EARTH]
 if(moon&&moon.r>0&&Math.hypot(x-moon.x,y-moon.y)<Math.max(14,moon.r)){
  if(!moon.behind||Math.hypot(x-earth.x,y-earth.y)>earth.r)return MOON
 }
 if(selected>=0)return -1
 return points.findIndex((p,i)=>Math.hypot(x-p.x,y-p.y)<Math.max(18,p.r*(i===6?1.7:1.08)))
}
canvas.onpointerdown=e=>{
 cameraMove=null
 canvas.setPointerCapture(e.pointerId)
 drag={x:e.clientX,y:e.clientY,dx,dy,turn,pitch}
}
canvas.onpointermove=e=>{
 const x=e.clientX,y=e.clientY
 canvas.style.cursor=drag?'grabbing':(selected<0||selected===EARTH)&&hit(x,y)>=0?'pointer':'grab'
 if(!drag)return
 const a=x-drag.x,b=y-drag.y
 if(selected<0){dx=drag.dx+a;dy=drag.dy+b}
 else{const radius=Math.max(40,points[selected].r);turn=drag.turn-1.42*a/radius;pitch=Math.max(-1.54,Math.min(1.54,drag.pitch-1.25*b/radius))}
}
canvas.onpointercancel=()=>drag=null
canvas.onpointerup=e=>{
 dirty=true
 if(drag&&(selected<0||selected===EARTH)&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6){
  const i=hit(e.clientX,e.clientY);if(i>=0)select(i)
 }
 drag=null
}
function scale(f,x=w/2,y=h/2){
 const z=Math.max(.6,Math.min(selected<0?3:accelerated()?8:5,zoom*f))
 dx=(dx+w/2-x)*z/zoom+x-w/2;dy=(dy+h/2-y)*z/zoom+y-h/2;zoom=z
 if(selected>=0){dragUntil=performance.now()+155;requestDetail()}
}
canvas.onwheel=e=>scale(e.deltaY>0?.9:1.11,e.clientX,e.clientY)
id('plus').onclick=()=>scale(1.2);id('minus').onclick=()=>scale(1/1.2)
id('reset').onclick=reset
id('paths').onclick=()=>showPaths=id('paths').classList.toggle('on')
id('names').onclick=()=>showNames=id('names').classList.toggle('on')
function rate(n){
 speed=Math.min(rates.length-1,Math.max(0,n))
 $('output').textContent=rates[speed].toLocaleString('cs')+'×'
}
id('slow').onclick=()=>rate(speed-1);id('fast').onclick=()=>rate(speed+1)
id('play').title='Pozastavit'
id('play').onclick=()=>{
 paused=!paused;id('play').innerHTML=icon(paused?'start':'play');id('play').title=paused?'Spustit':'Pozastavit'
}
id('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
if(!document.fullscreenEnabled)id('full').hidden=true
id('close').onclick=()=>dialog.close()
id('catalog').onclick=()=>{
 $('section').innerHTML='<h2>Katalog těles</h2><div class="grid"></div>'
 order.forEach(i=>{
  const name=data[i][0]
  const b=document.createElement('button'),g=surface(144,104)
  draw(g,i,maps[i],72,52,i===6?30:43,initialLon[i],initialPitch[i],0,1,i===MOON?-.48:.94)
  b.append(g.canvas,name);b.onclick=()=>{dialog.close();select(i)}
  $('.grid').append(b)
 })
 dialog.showModal()
}
id('help').onclick=()=>{
 $('section').innerHTML='<h2>Ovládání</h2><p>Klikněte na Slunce, planetu nebo Měsíc. Měsíc otevřete také z karty Země. Posuvník měsíčních fází mění čas celé simulace. Vzdálenost Měsíce od Země jsme pro přehlednost zkrátili. Tažením měníte pohled na těleso nebo posouváte soustavu. V detailu Země zkuste volbu Noc. Světla měst se objevují za soumraku. Kolečkem nebo tlačítky + a − měníte přiblížení.</p><p>Mezerník zastaví čas, šipky přepínají tělesa a Esc vás vrátí do přehledu. Dvojité šipky mění rychlost animace.</p><p>Při 1× odpovídá sekunda 20 minutám. Zemský den tedy trvá 72 sekund. V detailu Venuše můžete přepínat mezi oblačností a povrchem. Automatická kvalita při přiblížení načte jemnější vrstvy a při poklesu výkonu sníží rozlišení vykreslování. Úsporná kvalita omezuje rozlišení map na 4K. Maximální kvalita načte největší mapy povolené zařízením. Číslo u mapy udává šířku zdroje, vrstva 8K je dopočítaná oblačnost nebo sluneční granulace. Při velkém přiblížení WebGL 2 dopočítává ještě jemnější detaily. Výchozí polohy, vzdálenosti, velikosti a sluneční aktivita jsou ilustrační.</p><p>Notou ovládáte hudbu. Šipka vedle názvu přepíná mezi skladbami Zenit a Perigeum. Reproduktor zapíná volitelné zvuky těles. V kartě tělesa také můžete spustit zvuk a nastavit jeho hlasitost. Na Zemi se při přechodu do noci mění zvuky pobřeží. Pod přehrávačem najdete původ zvuku. Na Marsu uslyšíte úryvek filtrované nahrávky NASA/JPL-Caltech z mikrofonu Perseverance. U Měsíce uslyšíte zrychlený záznam ze seismometru mise Apollo 12. U ostatních těles vycházejí zvuky z popisů měření, která jsme volně převedli do slyšitelné podoby. Používají také violoncella a zvony z VSCO 2 CE.</p><p>Pozemské nahrávky pocházejí z <a href="https://github.com/rafaelmardojai/blanket/blob/master/SOUNDS_LICENSING.md" target="_blank" rel="noopener">knihovny Blanket</a>. Pro pobřeží jsme upravili a smíchali nahrávku <a href="https://freesound.org/people/Luftrum/sounds/48412/" target="_blank" rel="noopener">oceanwavescrushing.wav od Luftruma</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>), kterou pro Blanket upravil Porrumentzio.</p><p>Zenit vznikl z nahrávek klavíru, varhan, harmonia, harfy, smyčců, dřevěných dechů, žesťů a bicích. Nahrávky orchestru a varhan pocházejí z <a href="https://github.com/sgossner/VSCO-2-CE" target="_blank" rel="noopener">VSCO 2 CE</a>. Další bicí nahrál Vincent Sermone (<a href="https://github.com/michaelwillis/tchimera-drum-kit" target="_blank" rel="noopener">Tchimera Drum Kit</a>). Ve skladbách zaznívají také upravené nahrávky nástrojů z knihovny <a href="https://github.com/nbrosowsky/tonejs-instruments" target="_blank" rel="noopener">Tonejs Instruments</a> od Nicholause P. Brosowského (<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>).</p><p>Mapy povrchů, mraků a nočního osvětlení poskytl <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noopener">Solar System Scope</a> pod licencí <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Doplnili jsme stínování, odlesky, pohyb oblačnosti a záři měst.</p><a href="https://science.nasa.gov/solar-system/" target="_blank" rel="noopener">Více o soustavě na webu NASA ↗</a>'
 dialog.showModal()
}
onkeydown=e=>{
 if(dialog.open)return
 if(e.key!=='Escape'&&e.target?.matches?.('input,select,button,summary,a')&&(e.code==='Space'||e.target.matches('input,select')))return
 if(e.key==='Escape'&&selected>=0)select(-1)
 if(e.key==='ArrowRight')select(neighbor(selected,1))
 if(e.key==='ArrowLeft')select(neighbor(selected,-1))
 if(e.code==='Space'){e.preventDefault();id('play').click()}
}
