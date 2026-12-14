// The descriptions distinguish a microphone recording from an illustrative
// mapping of reported measurements. Order follows the catalogue.
export const soundInfo=[
 ['Kmity Slunce','Model podle SOHO','Pásmo kolem 3 mHz jsme zrychlili 42 000×. Z hlubokého zvuku vystupují krátké šumy podle polohy erupcí.','NASA · SOHO','https://www.nasa.gov/solar-system/sounds-of-the-sun/'],
 ['Magnetické pole','Model podle BepiColombo','Při přibližování k Merkuru se tón violoncell prohlubuje s rostoucí intenzitou pole. Při odletu se v turbulentní oblasti rychle rozkolísá.','ESA · BepiColombo','https://www.esa.int/ESA_Multimedia/Videos/2021/10/Sound_of_the_solar_wind_at_Mercury'],
 ['Ionosféra','Model podle Parker Solar Probe','Výška zvuku sleduje oblouk rádiového signálu zachyceného při průletu ionosférou. Sedm minut jsme zkrátili na 42 sekund.','NASA · FIELDS','https://www.nasa.gov/science-research/heliophysics/nasas-parker-solar-probe-discovers-natural-radio-emission-in-venus-atmosphere/'],
 ['Pobřeží','Terénní nahrávky','Příboj z dánského pobřeží doprovázejí přes den ptáci a po setmění cvrčci. Zkus přepnout mezi dnem a nocí.','Blanket · autoři nahrávek','https://github.com/rafaelmardojai/blanket/blob/master/SOUNDS_LICENSING.md'],
 ['Vítr na Marsu','Mikrofon vozítka Perseverance','Vítr na Marsu 20. února 2021. Použili jsme část filtrované nahrávky NASA/JPL-Caltech v původní rychlosti. Upravili jsme hlasitost a zvýraznili vyšší frekvence. Hluboké poryvy nejlépe uslyšíš ve sluchátkách.','NASA/JPL-Caltech · originál','https://science.nasa.gov/resource/nasas-perseverance-rover-microphone-captures-sounds-from-mars/'],
 ['Rádiové bouře','Model podle Radio JOVE','V delších vlnách šumu se ozývají rychlé série krátkých prasknutí. Napodobují dva typy rádiových záblesků Jupiteru, označované L a S.','NASA · Radio JOVE','https://radiojove.gsfc.nasa.gov/faq/'],
 ['Prach prstenců','Model podle Cassini','Praskání představuje nárazy zrnek prachu do antény sondy. V téměř prázdné mezeře mezi prstenci a planetou vyniknou jemnější signály plazmatu.','NASA · Cassini RPWS','https://science.nasa.gov/missions/cassini/cassini-finds-the-big-empty-close-to-saturn/'],
 ['Polární signál','Model podle Voyageru 2','Souvislé rádiové pásmo 40 až 100 kHz jsme převedli do slyšitelného rozsahu. Pomalá změna hlasitosti a směru znázorňuje otáčení magnetického pole.','NASA · Voyager 2','https://ntrs.nasa.gov/citations/19860059524'],
 ['Rádiové pulzy','Model podle Voyageru 2','Krátké úzkopásmové pulzy střídají klidnější úseky. Rytmus vychází z rotace Neptunu, kterou jsme pro poslech zkrátili na 16 sekund.','NASA · Voyager 2','https://ntrs.nasa.gov/citations/19900031382'],
 ['Otřesy Měsíce','Seismometr Apolla 12','Dne 19. ledna 1970 zachytil seismometr mise Apollo 12 otřesy po dopadu na Měsíc. Posloucháš 128× zrychlené vibrace povrchu. Záznam dlouhý přes 85 minut tak uslyšíš za 40 sekund.','NASA · Měsíční otřesy','https://science.nasa.gov/moon/moonquakes/']
]
export function soundtrack(musicButton,effectButton,skipButton,trackLabel){
 const positions=new Float64Array(soundInfo.length)
 const titles=['Zenit','Perigeum']
 const tracks=[new Audio('zenit-final.mp3'),new Audio('orbita.mp3')]
 for(const song of tracks){song.loop=true;song.preload='none'}
 let index=0,fade
 let music=tracks[index]
 music.volume=.62
 let context,master,active,listen,renderIcon,level=.68,day=.6,failed=false,body=-1,ambient=false,musical=true,started=false
 function controls(){
  if(listen){
   listen.innerHTML=renderIcon(ambient?'play':'start')+(failed?'Zkusit znovu':soundInfo[body][0])
   listen.setAttribute('aria-pressed',String(ambient))
   listen.title=failed?'Zvuk se nepodařilo načíst':(ambient?'Vypnout':'Přehrát')+' zvuk tělesa'
  }
  if(trackLabel)trackLabel.textContent=titles[index]
  if(skipButton)skipButton.title='Přehrát '+titles[1-index]

  for(const [button,on,text] of [[musicButton,musical&&started,'Hudba · '+titles[index]],[effectButton,ambient,'Zvuky těles']]){
   button.classList.toggle('on',on)
   button.setAttribute('aria-pressed',String(on))
   button.title=text+(on?' – vypnout':' – zapnout')
  }
 }
 function play(){
  music.play().catch(err=>{
   if(err.name!=='AbortError'){musical=false;controls()}
  })
 }
 function init(){
  if(!context){
   context=new AudioContext()
   master=context.createGain()
   master.gain.value=level
   master.connect(context.destination)
  }
  if(context.state==='suspended')context.resume()
 }
 async function clip(key,signal){
  const res=await fetch('sounds/'+key+'.mp3',{signal})
  if(!res.ok)throw Error('Zvuk '+key+' není dostupný')
  const bytes=await res.arrayBuffer()
  if(signal.aborted)return
  const buffer=await context.decodeAudioData(bytes)
  // Remove tiny MP3 endpoint errors over 1 ms without silencing the loop.
  if(key!=='flare'){
   const n=Math.round(buffer.sampleRate*.001)
   for(let k=0;k<buffer.numberOfChannels;k++){
    const x=buffer.getChannelData(k),delta=(x[x.length-1]-x[0])*.5
    for(let j=0;j<n;j++){
     const taper=delta*(1-j/n)**2
     x[j]+=taper
     x[x.length-1-j]-=taper
    }
   }
  }
  return buffer
 }
 // Only the current body and the tail of the preceding one stay in memory.
 async function transition(){
  failed=false
  if(active){
   const old=active,t=context.currentTime
   active=null
   // Continue each flyby on return instead of replaying the opening.
   if(old.duration)positions[old.body]=(old.offset+Math.max(0,t-old.start))%old.duration
   old.request.abort()
   old.volume.gain.setTargetAtTime(0,t,.17)
   for(const node of old.sources)node.stop(t+1.1)
   setTimeout(()=>old.volume.disconnect(),1300)
  }
  if(!ambient||body<0)return
  const scene=active={body,volume:context.createGain(),sources:new Set(),request:new AbortController(),
   mix:[],lastBurst:-Infinity,seen:new Set()}
  scene.volume.gain.value=0
  scene.volume.connect(master)
  try{
   const keys=body===3?[3,'night']:body===0?[0,'flare']:[body]
   const buffers=await Promise.all(keys.map(k=>clip(k,scene.request.signal)))
   if(scene!==active)return
   if(body===0)scene.flare=buffers.pop()
   const t=context.currentTime+.02
   scene.start=t
   scene.duration=buffers[0].duration
   scene.offset=positions[body]
   buffers.forEach((buffer,k)=>{
    const node=context.createBufferSource(),gain=context.createGain()
    node.buffer=buffer
    node.loop=true
    gain.gain.value=body===3?Math.sqrt(k?1-day:day):1
    node.connect(gain).connect(scene.volume)
    scene.mix.push(gain.gain)
    scene.sources.add(node)
    node.start(t,scene.offset)
   })
   scene.volume.gain.setTargetAtTime(1,t,.31)
  }catch(err){
   if(scene!==active)return
   console.warn('Zvuk tělesa',err)
   ambient=false
   transition()
   failed=true
   controls()
  }
 }
 function update(angle,events){
  if(body===3){
   const amount=Math.max(0,Math.min(1,.5+.74*Math.cos(angle)))
   if(amount!==day){
    day=amount
    active?.mix.forEach((gain,k)=>gain.setTargetAtTime(Math.sqrt(k?1-day:day),context.currentTime,.25))
   }
  }
  const scene=active
  if(!scene?.flare||!events)return
  const t=context.currentTime
  for(const event of events){
   if(!event.blast||event.life<.26||event.life>.5||scene.seen.has(event.id))continue
   scene.seen.add(event.id)
   if(scene.seen.size>32)scene.seen.delete(scene.seen.values().next().value)
   if(t-scene.lastBurst<4)continue
   scene.lastBurst=t
   const burst=context.createBufferSource(),pan=context.createStereoPanner()
   burst.buffer=scene.flare
   if(burst.playbackRate)burst.playbackRate.value=.93+.19*Math.min(1,event.height*3||.5)
   pan.pan.value=event.x*.78
   burst.connect(pan).connect(scene.volume)
   scene.sources.add(burst)
   burst.onended=()=>scene.sources.delete(burst)
   burst.start()
  }
 }
 function unlock(){
  if(started)return
  started=true
  controls()
  if(musical)play()
 }
 function finishFade(){
  clearInterval(fade)
  tracks[1-index].pause()
  music.volume=.62
 }
 if(skipButton)skipButton.onclick=()=>{
  finishFade()
  const previous=music
  const audible=started&&musical
  index=1-index
  music=tracks[index]
  music.currentTime=0
  music.volume=audible?0:.62
  musical=true
  if(!started){unlock();return}
  controls()
  play()
  if(!audible)return
  const start=performance.now()
  fade=setInterval(()=>{
   const t=Math.min(1,(performance.now()-start)/1150)*Math.PI/2
   previous.volume=.62*Math.cos(t)
   music.volume=.62*Math.sin(t)
   if(t>=Math.PI/2)finishFade()
  },35)
 }
 musicButton.onclick=()=>{
  finishFade()
  if(!started){unlock();return}
  musical=!musical
  if(musical)play();else music.pause()
  controls()
 }
 effectButton.onclick=()=>{
  ambient=!ambient
  if(ambient)init()
  transition();controls()
 }
 controls()
 return {unlock,update,select(i){listen=null;body=i;transition()},
  bind(button,slider,icon){
   listen=button
   renderIcon=icon
   listen.onclick=effectButton.onclick
   slider.value=level*100
   slider.oninput=()=>{
    level=slider.valueAsNumber/100
    if(master)master.gain.setTargetAtTime(level,context.currentTime,.04)
   }
   controls()
  }
 }
}
