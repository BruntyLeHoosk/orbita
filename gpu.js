// Orthographic ray/sphere intersection. Only the inspected body occupies GPU memory.
const vertexSource=`#version 300 es
out vec2 screen;
uniform vec4 crop;
uniform vec2 rotation;
void main(){
 vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
 vec2 xy=crop.xy+vec2(p.x,-p.y)*crop.zw;
 screen=vec2(dot(xy,rotation), dot(xy,vec2(-rotation.y,rotation.x)));
 gl_Position=vec4(p,0.,1.);
}`
// Radius in Saturn radii, mean opacity and dust colour beyond each edge.
// Both sphere shaders integrate the same softened steps as the Canvas rings.
export const ringBands=[
 [1.18,.2,'173,162,154'],[1.442,.83,'235,217,187'],
 [1.914,.036,'220,203,178'],[1.984,.55,'220,203,178'],
 [2.188,.06,'220,203,178'],[2.195,.55,'220,203,178'],[2.28,0,'220,203,178']
]
const fragmentSource=`#version 300 es
precision highp float;
in vec2 screen;
out vec4 color;
uniform highp sampler2D albedo,clouds,night,atmosphere;
uniform bool hasLayer;
uniform vec4 view;
uniform vec3 sunlight;
uniform int body;
const float PI=3.14159265359;
float hash(vec2 p){
 vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 a+=dot(a,a.yzx+33.33);
 return fract((a.x+a.y)*a.z);
}
// Wrap the longitude grid before hashing. Keep fine features in the
// rotating body's coordinates and fade them below the pixel footprint.
float field(vec2 p,float width){
 vec2 a=floor(p),f=fract(p);
 a.x=mod(a.x,width);
 vec2 b=vec2(mod(a.x+1.,width),a.y);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(a),hash(b),f.x),
            mix(hash(a+vec2(0,1)),hash(b+vec2(0,1)),f.x),f.y)-.5;
}
float crater(vec2 st,float cells,vec2 lightDir,float density,float lat){
 vec2 p=st*cells;
 vec2 id=floor(p);
 id.x=mod(id.x,cells);
 float seed=hash(id+17.);
 if(seed>density)return 0.;
 vec2 center=vec2(hash(id+9.),hash(id+39.))-.5;
 float size=.072+.112*hash(id+27.);
 vec2 v=(fract(p)-.5-center*.39)*vec2(max(.83,lat),1.)/size;
 float r=length(v);
 float edge=r+.1*field(p*9.,cells*9.);
 float slope=dot(v,lightDir)/max(.4,r);
 float bowl=(1.-smoothstep(.72,1.,edge))*smoothstep(.06,.68,edge);
 float rim=1.-smoothstep(.0,.32,abs(edge-1.08));
 return (slope*(rim*.41-bowl*.5)+.1*rim-.09*bowl)*(.6+seed);
}
vec2 eddy(vec2 st,float scale){
 vec2 p=st*scale,id=floor(p);
 id.x=mod(id.x,scale);
 vec2 delta=fract(p)-.5-(vec2(hash(id+11.),hash(id+5.))-.5)*.24;
 delta.y*=1.43;
 float falloff=max(0.,1.-length(delta)*2.65);
 float a=falloff*falloff*13.*(hash(id+41.)-.5);
 float c=cos(a),s=sin(a);
 return st+(mat2(c,s,-s,c)*delta-delta)*vec2(1.,.6993)/scale;
}
float wisps(vec2 st,float pixel){
 st+=vec2(.0781,.0517)*float(body);
 float stretch=body==6?2.54:body==7?2.18:body==8?1.39:body==2?1.22:1.;
 st.y*=stretch;
 vec2 p=eddy(eddy(st,46.),132.);
 p=mix(st,p,body==5?.97:body==8?.87:.65);
 float a=field(p*vec2(58.,184.),58.);
 float b=field(p*vec2(152.,480.)+a*1.65,152.);
 float d=field(p*vec2(306.,970.)+vec2(a,b)*2.35,306.);
 float strands=field(p*vec2(610.,2210.)+vec2(a+b,b)*3.2+d*1.4,610.);
 float fine=1.-smoothstep(.24,.76,pixel*2210.);
 return .42*a+.49*b+.4*d+fine*.33*strands;
}
float granules(vec2 st,float t){
 vec2 p=st*1664.,i=floor(p),f=fract(p);
 float nearest=3.,second=3.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
   vec2 cell=vec2(x,y),key=i+cell;
   key.x=mod(key.x,1664.);
   vec2 rand=vec2(hash(key),hash(key+17.));
   vec2 offset=cell+.5+.42*sin(rand*6.283+t*.55)-f;
   float d=dot(offset,offset);
   second=min(second,max(nearest,d));
   nearest=min(nearest,d);
 }
 return .68*smoothstep(.03,.44,second-nearest)-.37*nearest-.25;
}
// Catmull-Rom reconstruction for close views. The two middle weights
// share a hardware linear sample, so a four-by-four kernel costs nine taps.
vec3 filtered(highp sampler2D tex,vec2 uv,vec2 dx,vec2 dy){
 vec2 size=vec2(textureSize(tex,0));
 float span=max(length(dx*size),length(dy*size));
 vec3 base=textureGrad(tex,uv,dx,dy).rgb;
 if(span>=1.15)return base;
 vec2 pixel=uv*size-.5, f=fract(pixel);
 vec2 center=floor(pixel)+.5;
 vec2 a=f*(-.5+f*(1.-.5*f));
 vec2 b=1.+f*f*(-2.5+1.5*f);
 vec2 d=.5*f*f*(f-1.);
 vec2 c=1.-a-b-d;
 vec2 sum=b+c;
 vec2 mid=(center+c/sum)/size,lo=(center-1.)/size,hi=(center+2.)/size;
 vec3 result=
 a.y*(a.x*textureLod(tex,lo,0.).rgb+sum.x*textureLod(tex,vec2(mid.x,lo.y),0.).rgb+d.x*textureLod(tex,vec2(hi.x,lo.y),0.).rgb)+
 sum.y*(a.x*textureLod(tex,vec2(lo.x,mid.y),0.).rgb+sum.x*textureLod(tex,mid,0.).rgb+d.x*textureLod(tex,vec2(hi.x,mid.y),0.).rgb)+
 d.y*(a.x*textureLod(tex,vec2(lo.x,hi.y),0.).rgb+sum.x*textureLod(tex,vec2(mid.x,hi.y),0.).rgb+d.x*textureLod(tex,hi,0.).rgb);
 return mix(clamp(result,0.,1.),base,smoothstep(.72,1.15,span));
}
void main(){
 float radius=length(screen);
 float aa=fwidth(radius);
 float z=sqrt(max(0.,1.-radius*radius));
 float c=cos(view.y),s=sin(view.y);
 vec3 n=vec3(screen.x,screen.y*c+z*s,z*c-screen.y*s);
 float lon=atan(n.x,n.z)+view.x;
 vec2 uv=vec2(lon*.5,asin(clamp(n.y,-1.,1.)))/PI+.5;
 // Use continuous derivatives on both sides of the longitude seam.
 vec2 dx=dFdx(uv),dy=dFdy(uv);
 dx.x-=round(dx.x);dy.x-=round(dy.x);
 float t=view.z;
 float mu=dot(n,sunlight);
 float rim=1.-z;
 float light=.018+1.09*sqrt(clamp((mu+.019)/1.019,0.,1.));
 if(radius>1.001){color=vec4(0.);return;}
 vec3 base=filtered(albedo,uv,dx,dy);
 // A small local contrast correction restores features lost to minification.
 vec3 soft=textureGrad(albedo,uv,dx*1.95,dy*1.95).rgb;
 base=clamp(base+clamp((base-soft)*.28,-.04,.04),0.,1.);
 vec2 st=vec2(fract(uv.x),uv.y*.5);
 float pixel=max(length(dx*vec2(1.,.5)),length(dy*vec2(1.,.5)));
 float detail=smoothstep(360.,1440.,view.w)*(1.-smoothstep(.00045,.00165,pixel));
 float fine=detail*(1.-smoothstep(.00014,.00043,pixel));
 // At extreme zoom resolve another octave on a virtual 16384 x 8192
 // longitude/latitude grid. Evaluate only visible samples, never a 512 MiB map.
 float micro=1.-smoothstep(.5,1.42,pixel*16384.);
 vec3 rgb;
 if(body==0){
   vec2 p=st*640.;
   vec2 drift=vec2(field(st*51.+t*.16,51.),field(st*77.-t*.22,77.));
   vec2 flow=p+drift*2.;
   float cell=.5+field(flow+t*.21,640.)*.48+field(flow*2.7-t*.26,1728.)*.34+field(flow*5.2,3328.)*.18;
   if(fine>0.){
     vec2 plasma=vec2(field(flow*1.8+t*.31,1152.),field(flow*2.35-t*.36,1504.));
     vec2 grain=st+drift*.002+plasma*.00066;
     float lanes=hasLayer?(textureGrad(atmosphere,vec2(grain.x,grain.y*2.),dx,dy).r-.502)*2.12:
       granules(grain,t);
     float heat=field(grain*3264.+t*.32,3264.);
     cell+=fine*(lanes*.32+heat*.39);
     if(micro>0.)cell+=micro*.2*field(grain*16384.+t*.32,16384.);
   }
   vec3 hot=textureGrad(albedo,uv+drift*vec2(.002,.004),dx,dy).rgb;
   float intensity=clamp(.65*hot.g+.35*base.g+(cell-.5)*.52,0.,1.);
   rgb=mix(vec3(.86,.115,.008),vec3(1.17,.54,.028),smoothstep(.08,.72,intensity));
   rgb+=vec3(.04,.31,.31)*smoothstep(.62,1.,intensity);
   rgb*=.86+.19*z;
   rgb+=vec3(.18,.28,.09)*pow(rim,6.);
 }else if(body==3){
   light=(.019+1.07*sqrt(clamp((mu+.1)/1.1,0.,1.)))*smoothstep(-.1,.105,mu);
   vec2 cloudUV=uv+vec2(t*(.85/2048.),0.);
   float cloud=filtered(clouds,cloudUV,dx,dy).r;
   float lat=max(.001,length(n.xz));
   vec2 offset=vec2((n.z*sunlight.x-n.x*sunlight.z)/max(.2,lat),2.*(sunlight.y-n.y*mu));
   offset*=.0011/(lat*(.52+max(0.,mu)));
   float shadow=textureGrad(clouds,cloudUV+offset,dx,dy).r*smoothstep(0.,.18,mu);
   vec3 eye=vec3(0.,s,c);
   float halfInv=inversesqrt(max(.001,2.+2.*dot(eye,sunlight)));
   float spec=pow(clamp((mu+z)*halfInv,0.,1.),115.)*smoothstep(.0,.24,mu);
   float water=smoothstep(.04,.24,base.b-base.r);
   if(detail>0.){
     float land=field(st*1260.,1260.)*.14*detail+field(st*3350.,3350.)*.18*fine;
     if(micro>0.)land+=field(st*16384.,16384.)*.16*micro;
     base*=1.+land*(1.-water);
     float glitter=field(st*vec2(1594.,2980.)+t*.13,1594.);
     spec*=1.+fine*(glitter*1.35);
     float vapor=wisps(st+vec2(t*(.85/2048.),0.),pixel);
     cloud=clamp(cloud+cloud*(1.-cloud)*vapor*detail*.91,0.,1.);
   }
   float darkness=1.-smoothstep(-.265,.065,mu);
   vec3 city=filtered(night,uv,dx,dy);
   float lights=max(0.,city.r-.052);
   vec3 terrain=base*(1.-shadow*.3)+vec3(.51,.52,.49)*water*spec;
   rgb=mix(terrain,vec3(.99),cloud*.96)*light;
   rgb+=darkness*(vec3(.006,.014,.038)+.068*cloud);
   rgb+=vec3(4.,2.55,1.24)*lights*darkness*(1.-cloud*.6);
   rgb+=vec3(1.,.51,.19)*(.052+.13*cloud)*(1.-smoothstep(.0,.19,abs(mu+.018)));
   rgb+=vec3(.25,.55,1.)*(1.36*rim*rim*rim+.18*rim)*smoothstep(-.32,.48,mu);
 }else{
   if(body==6 && n.y>0.){
     float d=length(n.xz-n.y*sunlight.xz/sunlight.y);
     float blur=.014+2.4/view.w;
     float dust=0.;
     ${ringBands.map(([r,a],j)=>`dust+=(${(a-(ringBands[j-1]?.[1]??0)).toFixed(3)})*smoothstep(${r}-blur,${r}+blur,d);`).join('\n     ')}
     light*=1.-.72*dust;
   }
   if(body==1 || body==4 || body==9 || body==10){
     // Keep the length of the tangent projection. Relief naturally fades
     // under overhead lighting and grows at grazing incidence.
     float lat=length(n.xz);
     vec3 east=vec3(n.z,0.,-n.x)/max(.001,lat);
     vec2 sun=vec2(dot(east,sunlight),dot(cross(n,east),sunlight));
     vec2 stepUV=sun/vec2(textureSize(albedo,0));
     stepUV.x/=max(.45,lat);
     float relief=textureGrad(albedo,uv-stepUV,dx,dy).g-textureGrad(albedo,uv+stepUV,dx,dy).g;
     light*=1.+clamp(relief*1.65,-.27,.27);
     if(detail>0.){
       float density=body==1?.36:body==9?.21:body==4?.12:.044;
       float pits=crater(st,172.,sun,density,lat)*detail+crater(st,435.,sun,density*1.38,lat)*fine;
       float stone=field(st*1480.,1480.)*.13*detail+field(st*3360.,3360.)*.19*fine;
       if(micro>0.){
         float grit=field(st*16384.,16384.);
         float rock=field(st*7220.+grit*.53,7220.);
         stone+=micro*(grit*.14+rock*.11);
         pits+=micro*crater(st,970.,sun,density,lat)*.67;
       }
       light*=1.+pits+stone*(1.15-.55*clamp(mu,0.,1.));
     }
   }else if(detail>0.){
     float swirl=hasLayer?(textureGrad(atmosphere,uv,dx,dy).r-.502)*3.2:wisps(st,pixel);
     if(micro>0.)swirl+=micro*.48*field(st*vec2(3776.,16384.)+swirl*1.7,3776.);
     float streak=field(st*vec2(38.,610.)+swirl*(body==6?.63:1.6)+float(body)*7.,38.);
     float contrast=body==5?.158:body==7?.067:body==6?.083:body==8?.142:.106;
     base*=1.+detail*contrast*(swirl+streak*.42);
   }
   if(body==2)base*=vec3(1.13,1.01,.91);
   if(body==9)light+=.078*(1.-smoothstep(-.04,.04,mu));
   rgb=base*light;
   if(body!=1 && body!=9)rgb+=(body>=7?vec3(.24,.4,.69):vec3(.42,.29,.21))*rim*rim*rim*smoothstep(-.22,.28,mu);
 }
 float alpha=1.-smoothstep(1.-aa,1.,radius);
 color=vec4(clamp(rgb,0.,1.)*alpha,alpha);
}`

export function createRenderer(){
 if(typeof WebGL2RenderingContext==='undefined')return null
 const canvas=document.createElement('canvas')
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,depth:false,stencil:false})
 if(!gl)return null
 const program=gl.createProgram()
 for(const [type,src] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]){
  const shader=gl.createShader(type)
  gl.shaderSource(shader,src);gl.compileShader(shader)
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){
   console.warn(gl.getShaderInfoLog(shader));return null
  }
  gl.attachShader(program,shader);gl.deleteShader(shader)
 }
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null
 gl.useProgram(program)
 const location=name=>gl.getUniformLocation(program,name)
 const view=location('view'),sun=location('sunlight'),body=location('body')
 const maxSize=gl.getParameter(gl.MAX_TEXTURE_SIZE)
 const crop=location('crop'),rotation=location('rotation')
 const viewport=gl.getParameter(gl.MAX_VIEWPORT_DIMS)
 const filter=gl.getExtension('EXT_texture_filter_anisotropic')
 const anisotropy=filter?Math.min(8,gl.getParameter(filter.MAX_TEXTURE_MAX_ANISOTROPY_EXT)):1
 const layers=['albedo','night','clouds','atmosphere']
 const samplers=layers.map(location),hasLayer=location('hasLayer')
 let textures=[]
 function release(list){for(const tex of list)if(tex)gl.deleteTexture(tex)}
 function clear(){release(textures);textures=[]}
 function stage(reuse){
  let next=[]
  return {
   put(j,image){
    const tex=gl.createTexture()
    if(!tex)throw Error('GPU texture unavailable')
    try{
     gl.activeTexture(gl.TEXTURE0+j)
     gl.bindTexture(gl.TEXTURE_2D,tex)
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
     if(filter)gl.texParameterf(gl.TEXTURE_2D,filter.TEXTURE_MAX_ANISOTROPY_EXT,anisotropy)
     // Cloud opacity, emission and the generated weather map are scalar.
     gl.texImage2D(gl.TEXTURE_2D,0,j?gl.R8:gl.RGBA8,j?gl.RED:gl.RGBA,gl.UNSIGNED_BYTE,image)
     gl.generateMipmap(gl.TEXTURE_2D)
     if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error('GPU texture upload failed')
     next[j]=tex
    }catch(error){gl.deleteTexture(tex);throw error}
    finally{gl.bindTexture(gl.TEXTURE_2D,textures[j]||null)}
   },
   commit(){
    if(gl.isContextLost())throw Error('Lost graphics context')
    if(reuse){next[0]=textures[0];textures[0]=null}
    if(!next[0])throw Error('Incomplete texture set')
    clear()
    textures=next;next=[]
    for(let j=0;j<layers.length;j++){
     gl.activeTexture(gl.TEXTURE0+j)
     gl.bindTexture(gl.TEXTURE_2D,textures[j]||null)
     gl.uniform1i(samplers[j],textures[j]?j:0)
    }
    gl.uniform1i(hasLayer,textures[3]?1:0)
   },
   dispose(){release(next);next=[]}
  }
 }
 function render(i,size,angle,pitch,time,light,elevation,tilt,box){
  if(!textures.length||gl.isContextLost())return null
  const [left,top,right,bottom]=box
  const w=Math.min(viewport[0],Math.max(1,Math.round((right-left)*size*.5)))
  const h=Math.min(viewport[1],Math.max(1,Math.round((bottom-top)*size*.5)))
  if(canvas.width!==w||canvas.height!==h){
   canvas.width=w;canvas.height=h
   gl.viewport(0,0,w,h)
  }
  gl.uniform4f(crop,(left+right)*.5,(top+bottom)*.5,(right-left)*.5,(bottom-top)*.5)
  gl.uniform2f(rotation,Math.cos(tilt),Math.sin(tilt))
  gl.uniform4f(view,angle%(2*Math.PI),pitch,time,size)
  gl.uniform3f(sun,-Math.sin(light)*Math.cos(elevation),Math.sin(elevation),Math.cos(light)*Math.cos(elevation))
  gl.uniform1i(body,i)
  gl.drawArrays(gl.TRIANGLES,0,3)
  return canvas
 }
 return {stage,render,clear,maxSize,lost:()=>gl.isContextLost()}
}
