// Reconstruct live events from simulation time. Seeking, pausing and camera
// movement leave the same active regions attached to the rotating photosphere.
const seed=Math.random()*10000
function randomAt(j){
 const n=Math.sin(seed+j*78.233)*43758.5453
 return n-Math.floor(n)
}
let glow
function coronaLayer(){
 if(glow)return glow
 const ctx=document.createElement('canvas')
 ctx.width=ctx.height=1536
 const g=ctx.getContext('2d')
 g.translate(768,768)
 const grad=g.createRadialGradient(0,0,320*.96,0,0,754)
 for(const [u,color] of [[0,'#ffb52e'],[.031,'#ff7b00ef'],[.057,'#fb500077'],[.18,'#ef4e0033'],[.46,'#ff500012'],[1,'#ff500000']])grad.addColorStop(u,color)
 g.fillStyle=grad;g.fillRect(-768,-768,1536,1536)
 g.globalCompositeOperation='lighter'
 for(let j=0;j<2400;j++){
  g.rotate(2.4)
  const h=321+19*randomAt(j)**4
  g.fillStyle='#ff750019'
  g.beginPath();g.moveTo(315,-2);g.lineTo(h,0);g.lineTo(316,2);g.fill()
 }
 return glow=ctx
}
export function solarEvents(time,angle,pitch){
 const list=[]
 const cp=Math.cos(pitch),sp=Math.sin(pitch)
 const step=1.36,latest=Math.floor(time/step)
 for(let j=latest-11;j<=latest;j++){
  const rand=k=>randomAt(j*17+k)
  const age=time-step*(j+.85*rand(1))
  const duration=5.8+8.8*rand(2),life=age/duration
  if(life<=0||life>=1)continue
  const side=j%2?1:-1
  const lon=(j%3?side*(1.15+.81*rand(3)):rand(3)*Math.PI*2)-angle
  const lat=(rand(4)-.5)*1.58
  const sl=Math.sin(lon),cl=Math.cos(lon),ca=Math.cos(lat),sa=Math.sin(lat)
  const x=sl*ca,y=sa*cp-cl*ca*sp,z=sa*sp+cl*ca*cp
  const a=rand(5)*1.5-.75,ta=Math.sin(a),tb=Math.cos(a)
  const tx=-sl*sa*tb+cl*ta,ty=ca*cp*tb+(cl*sa*tb+sl*ta)*sp
  const blast=rand(6)>.64
  const height=(.085+.19*rand(7))*Math.sin(life*Math.PI)**.72*(blast?1+life*.86:1)
  if(z<0 && (1+height*1.6)**2*(1-z*z)<1)continue
  list.push({id:j,x,y,z,tx,ty,life,height,blast,phase:rand(8)*15,lean:rand(9)-.5,
   width:(.038+rand(10)*.096)*Math.sin(life*Math.PI)**.48})
 }
 return list
}
export function drawActivity(c,r,events,front,dpr=1,moving=false){
 const alpha=c.globalAlpha
 const small=r*dpr<120
 const strands=small?3:moving?5:8
 const segments=small?3:6,steps=small?4:5
 c.save()
 c.globalCompositeOperation='lighter'
 c.lineJoin='round'
 if(!front)c.drawImage(coronaLayer(),-2.4*r,-2.4*r,4.8*r,4.8*r)
 c.scale(r,r)
 for(const {x,y,z,tx,ty,life,height,blast,phase,lean,width} of events){
  if((z>=0)!==front)continue
  const intensity=Math.sin(Math.PI*life)**.82 * Math.min(1,.24+Math.abs(x*ty-y*tx)*1.6)
  const f=life*12+phase
  const opacity=intensity*(front?.68:1)
  // Batch matching lengths of the bundle. Keep the same curve as the
  // sampling rate changes, with hotter, thicker knots moving up the legs.
  const paths=Array.from({length:segments},()=>new Path2D())
  for(let k=0;k<strands;k++){
   const shift=Math.sin(phase+k*35)
   const h=height*(1+.18*shift)
   const w=width*(1+.22*Math.cos(k*11+phase))
   for(let q=0;q<=segments*steps;q++){
    const t=q*Math.PI/(segments*steps),rise=Math.sin(t)
    const d=h*rise*(1+.04*Math.sin(f+t*9+k)+.02*Math.cos(t*18+f))
    const u=w*Math.cos(t)+d*(lean+.14*Math.sin(t*3+f*.42+shift)+.09*shift)
    const rr=1+d-u*u*.5
    const px=x*rr+tx*u,py=y*rr+ty*u
    if(q)paths[Math.floor((q-1)/steps)].lineTo(px,py)
    if(q%steps===0&&q<segments*steps)paths[q/steps].moveTo(px,py)
   }
  }
  for(let j=0;j<segments;j++){
   const t=Math.PI*(j+.5)/segments
   const heat=.5+.5*Math.sin(6*Math.sin(t)-f+t)
   const taper=.64+.25*Math.sin(t)+.24*heat
   for(let layer=0;layer<3;layer++){
    c.globalAlpha=alpha*opacity*(.61+.39*heat)*[.086,.29,.8][layer]
    c.lineWidth=taper*[.032,.009,.0023][layer]
    c.strokeStyle=['#ff3803','#fa4704','#ff9818'][layer]
    c.stroke(paths[j])
   }
  }
  if(blast && life>.3){
   // A shared curved plume detaches near the apex. Sample each particle
   // directly at its age, including when seeking backwards.
   const u=(life-.3)/.7,count=small?12:moving?24:48
   const plume=new Path2D()
   for(let k=0;k<count;k++){
    const speed=.29+.35*randomAt(k+phase)
    const spread=randomAt(k+phase+83)-.5
    const d=height*(.84-.5*u)+u*speed
    const b=d*(lean+.19*Math.sin(phase+2*u))+spread*(.044+.21*u)
    const tail=.003+.018*u*speed
    plume.moveTo(x*(1+d)+tx*b,y*(1+d)+ty*b)
    plume.lineTo(x*(1+d-tail)+tx*(b-tail*lean),y*(1+d-tail)+ty*(b-tail*lean))
   }
   c.globalAlpha=alpha*.68*Math.sin(u*Math.PI)**1.5
   c.strokeStyle='#ff8b23'
   c.lineWidth=.0036-.0017*u
   c.stroke(plume)
  }
  const flare=Math.exp(-((life-.33)**2)*70)
  for(const sign of [-1,1]){
   const px=x*(1-width*width*.5)+tx*width*sign,py=y*(1-width*width*.5)+ty*width*sign
   const radius=.049+.072*flare
   const glow=c.createRadialGradient(px,py,0,px,py,radius)
   glow.addColorStop(0,'#ffd891db');glow.addColorStop(.32,'#ff961a66');glow.addColorStop(1,'#ff6a0000')
   c.globalAlpha=alpha*intensity*(.22+flare*.56);c.fillStyle=glow
   c.fillRect(px-radius,py-radius,radius*2,radius*2)
  }
 }
 c.restore()
}
