'use strict';
(() => {
const P=window.PrismRace;
const $=id=>document.getElementById(id);
const canvas=$('scene');
const gl=canvas.getContext('webgl',{alpha:false,antialias:true});
if(!gl){$('start').textContent='3D unavailable in this browser';return;}
const palette=[
 [1,.62,.76],[.86,.67,1],[.56,.79,1],[.55,1,.91],[1,.88,.64],[1,.62,.76]
];
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const mul=(a,t)=>a.map(x=>x*t);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>mul(v,1/(Math.hypot(...v)||1));
const interpolate=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t));
function shader(type,source){
 const object=gl.createShader(type);
 gl.shaderSource(object,source);gl.compileShader(object);
 if(!gl.getShaderParameter(object,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(object));
 return object;
}
const precision=gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT).precision?'highp':'mediump';
const program=gl.createProgram();
gl.attachShader(program,shader(gl.VERTEX_SHADER,`
 precision ${precision} float;
 attribute vec3 aPos,aNormal,aColor;
 uniform vec3 uEye,uRight,uUp,uAhead,uOffset;
 uniform float uAspect,uScale;
 varying vec3 vPos,vNormal,vColor;
 varying float vDepth;
 void main(){
  vPos=aPos*uScale+uOffset;
  vNormal=aNormal;vColor=aColor;
  vec3 d=vPos-uEye;
  vec3 view=vec3(dot(d,uRight),dot(d,uUp),dot(d,uAhead));
  vDepth=view.z;
  gl_Position=vec4(view.x*1.28/uAspect,view.y*1.28,view.z*1.001-.14,view.z);
 }
`));
gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`
 precision ${precision} float;
 uniform vec3 uEye,uRight,uUp,uTint;
 uniform vec2 uRoll;
 uniform sampler2D uImage;
 uniform float uMaterial,uAlpha;
 varying vec3 vPos,vNormal,vColor;
 varying float vDepth;
 void main(){
  vec3 n=normalize(vNormal);
  vec3 light=normalize(vec3(-.45,.88,-.35));
  vec3 eye=normalize(uEye-vPos);
  float diffuse=max(0.,dot(n,light));
  float rim=pow(1.-max(0.,dot(n,eye)),2.5);
  float shine=pow(max(0.,dot(n,normalize(light+eye))),30.);
  vec3 rgb=vColor*(.54+.42*diffuse)+vec3(.14,.15,.2)*rim+shine*.32;
  if(uMaterial>1.5){
   vec3 local=vec3(dot(n,uRight),dot(n,uUp),dot(n,normalize(cross(uRight,uUp))));
   local.yz=mat2(cos(uRoll.x),sin(uRoll.x),-sin(uRoll.x),cos(uRoll.x))*local.yz;
   local.xz=mat2(cos(uRoll.y),sin(uRoll.y),-sin(uRoll.y),cos(uRoll.y))*local.xz;
   vec2 uv=.5+vec2(local.x*(local.z<0.?-1.:1.),-local.y)*.49;
   vec4 face=texture2D(uImage,uv);
   vec3 body=mix(uTint,face.rgb,smoothstep(.18,.92,face.a)*smoothstep(.12,.48,abs(local.z)));
   rgb=body*(.67+.38*diffuse)+rim*.23+shine*.26;
  }else if(uMaterial>1.1){
   rgb=mix(vColor*.61,uTint,.68)+shine*.21+rim*.14;
  }else if(uMaterial>.5){
   rgb=vColor*(.82+.18*diffuse)+vec3(.14)*rim;
  }else if(uMaterial>.1){
   float satin=.065*sin(vPos.x*.52+vPos.z*.06)+.09*rim;
   rgb+=vec3(.91,1.,1.13)*satin;
  }
  float haze=smoothstep(27.,78.,vDepth);
  gl_FragColor=vec4(mix(rgb,vec3(.021,.020,.034),haze),uAlpha*(1.-haze*.35));
 }
`));
gl.linkProgram(program);
if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
gl.useProgram(program);
const attrs=['aPos','aNormal','aColor'].map(name=>gl.getAttribLocation(program,name));
const uniforms=Object.fromEntries(['Eye','Right','Up','Ahead','Offset','Aspect','Scale','Tint','Image','Material','Alpha','Roll'].map(name=>[name,gl.getUniformLocation(program,'u'+name)]));
attrs.forEach(loc=>gl.enableVertexAttribArray(loc));
gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);
gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
gl.clearColor(.02,.019,.031,1);

const up=[0,1,0],white=[1,1,1];
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const pinGlow=[.66,.86,1],gateGlow=[1,.68,.90];
function vertex(list,point,normal,color){list.push(...point,...normal,...color);}
function quad(list,points,normal,color){
 for(const i of [0,1,2,0,2,3])vertex(list,points[i],normal,color);
}
function mesh(vertices){
 const buffer=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
 return {buffer,count:vertices.length/9};
}
function draw(m,offset=[0,0,0],scale=1,material=0,alpha=1,tint=white){
 gl.bindBuffer(gl.ARRAY_BUFFER,m.buffer);
 attrs.forEach((loc,i)=>gl.vertexAttribPointer(loc,3,gl.FLOAT,false,36,i*12));
 gl.uniform3fv(uniforms.Offset,offset);gl.uniform1f(uniforms.Scale,scale);
 gl.uniform1f(uniforms.Material,material);gl.uniform1f(uniforms.Alpha,alpha);
 gl.uniform3fv(uniforms.Tint,tint);gl.drawArrays(gl.TRIANGLES,0,m.count);
}
function strip(list,start,end,left,right,height,colorAt){
 for(let s=start;s<end;s+=.35){
  const next=Math.min(s+.35,end),p=P.point;
  quad(list,[p(s,left,height),p(s,right,height),p(next,right,height),p(next,left,height)],up,colorAt(s));
 }
}
const deck=[],wallFaces=[],wallCaps=[],arches=[],details=[];
const half=P.HALF;
strip(deck,-6,P.END+6,-half,half,0,s=>{
 const light=.62+.055*Math.sin(s*.47);
 return [light+.07,light+.075,light+.12];
});
for(const side of [-1,1]){
 for(let s=-6;s<P.END+6;s+=.35){
  const p=P.point,inner=side*half,outer=inner+side*.19,next=Math.min(s+.35,P.END+6);
  const h=.48;
  quad(deck,[p(s,outer,0),p(next,outer,0),p(next,outer,-.28),p(s,outer,-.28)],[side,.1,0],[.52,.55,.63]);
  quad(wallFaces,[p(s,inner,0),p(next,inner,0),p(next,inner,h),p(s,inner,h)],[-side,0,0],[.67,.75,.84]);
  quad(wallFaces,[p(s,outer,0),p(next,outer,0),p(next,outer,h),p(s,outer,h)],[side,0,0],[.69,.76,.83]);
  quad(wallCaps,[p(s,inner,h),p(s,outer,h),p(next,outer,h),p(next,inner,h)],up,[.94,.97,1]);
 }
 strip(details,8,P.END-3,side*2.92,side*2.95,.01,()=>[.81,.8,.88]);
}
for(let s=5;s<P.END;s+=5){
 for(const x of [-2.96,2.96])quad(details,[P.point(s,x,.017),P.point(s,x+.13,.017),P.point(s+.12,x+.13,.017),P.point(s+.12,x,.017)],up,[1,.96,1]);
}
for(let j=0;j<2;j++)for(let i=0;i<14;i++){
 const left=-half+i*half/7,right=left+half/7,s=P.END+j*.36;
 quad(details,[P.point(s,left,.026),P.point(s,right,.026),P.point(s+.36,right,.026),P.point(s+.36,left,.026)],up,(i+j)%2?[.14,.12,.23]:[.98,.97,1]);
}
for(const [s,shade] of [[20,1],[57,2],[93,3],[104.5,4]]){
 const px=a=>4.12*Math.cos(a),py=a=>4.12*Math.sin(a)-.15;
 for(let i=0;i<30;i++){
  const a=Math.PI*i/30,b=Math.PI*(i+1)/30,p=P.point,thick=s>100?.24:.12;
  quad(arches,[p(s,px(a),py(a)),p(s,px(b),py(b)),p(s,px(b)*.98,py(b)-thick),p(s,px(a)*.98,py(a)-thick)],[0,.35,-.94],palette[shade]);
  quad(arches,[p(s,px(a),py(a)),p(s,px(b),py(b)),p(s+.3,px(b),py(b)),p(s+.3,px(a),py(a))],up,[.7,.72,.8]);
 }
}
const trackMesh=mesh(deck),wallMesh=mesh(wallFaces),railMesh=mesh(wallCaps);
const archMesh=mesh(arches),detailMesh=mesh(details);
function sphere(){
 const v=[];
 const point=(i,j)=>{const a=i*Math.PI/16,b=j*Math.PI*2/24;return [Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];};
 for(let i=0;i<16;i++)for(let j=0;j<24;j++){
  const ps=[point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1)];
  for(const k of [0,1,2,0,2,3])vertex(v,ps[k],ps[k],[.91,.9,.98]);
 }
 return mesh(v);
}
function gateMesh(){
 const v=[],x=1.15,y=.16,z=.14;
 quad(v,[[-x,0,-z],[x,0,-z],[x,y*2,-z],[-x,y*2,-z]],[0,0,-1],[.73,.69,.87]);
 quad(v,[[-x,y*2,-z],[x,y*2,-z],[x,y*2,z],[-x,y*2,z]],up,[.98,.92,1]);
 quad(v,[[-x,0,z],[x,0,z],[x,y*2,z],[-x,y*2,z]],[0,0,1],[.75,.72,.86]);
 return mesh(v);
}
function haloMesh(){
 const vertices=[];
 for(let i=0;i<32;i++){
  const a=i*Math.PI/16,b=(i+1)*Math.PI/16;
  const point=(angle,r)=>[r*Math.cos(angle),0,r*Math.sin(angle)];
  quad(vertices,[point(a,.91),point(a,1),point(b,1),point(b,.91)],up,white);
 }
 return mesh(vertices);
}
const orb=sphere(),slider=gateMesh(),halo=haloMesh();
const art=P.names.map(n=>'../assets/marble-'+n.toLowerCase()+'.svg');
const tint=P.colors.map(c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255));
const images=art.map((src,i)=>{
 const image=new Image();
 const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([...tint[i].map(v=>Math.round(v*255)),0]));
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 image.onload=()=>{gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);};
 image.src=src;return texture;
});
let selected=-1,world,mode,camera,aim,timer=0,last=0,accumulator=0;
const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
const pickButtons=P.names.map((name,id)=>{
 const button=document.createElement('button');button.className='pick';
 button.setAttribute('aria-label',name);button.setAttribute('aria-pressed','false');
 const image=document.createElement('img');image.src=art[id];image.alt='';button.append(image);
 button.onclick=()=>{selected=id;pickButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===id)));};
 $('picks').append(button);return button;
});
function modeIs(next){
 mode=next;$('app').dataset.mode=next;
 $('pickPanel').hidden=next!=='ready';$('result').hidden=next!=='result';
 $('hud').hidden=next!=='racing';$('count').hidden=next!=='countdown';
}
function reset(){
 world=P.create(seed());selected=-1;timer=0;accumulator=0;
 pickButtons.forEach(b=>b.setAttribute('aria-pressed','false'));
 camera=P.point(-5.0,-.9,5.1);aim=P.point(8,0,-.6);
 modeIs('ready');
}
function results(){
 modeIs('result');
 const winner=world.results[0];
 $('resultTitle').textContent=P.names[winner.id]+' wins';
 $('podium').replaceChildren(...world.results.slice(0,3).map((m,i)=>{
  const entry=document.createElement('div'),rank=document.createElement('b'),img=document.createElement('img');
  rank.textContent=['1st','2nd','3rd'][i];img.src=art[m.id];img.alt='';
  entry.append(rank,img,P.names[m.id]);return entry;
 }));
}
function update(dt){
 if(mode==='countdown'){
  timer-=dt;$('count').textContent=timer>.25?Math.ceil(timer):'GO';
  if(timer<=0)modeIs('racing');
 }else if(mode==='racing'){
  accumulator+=dt;
  while(accumulator>=P.STEP){P.step(world);accumulator-=P.STEP;}
  const leader=world.marbles.find(p=>p.id===world.leader)||world.marbles[0];
  const sorted=world.marbles.slice().sort((a,b)=>b.s-a.s);
  const pack=sorted.slice(0,3);
  const s=clamp(pack.reduce((n,m)=>n+m.s,0)/pack.length,1,P.END);
  const lateral=pack.reduce((n,m)=>n+m.x,0)/pack.length;
  const blend=1-Math.exp(-dt*5);
  camera=interpolate(camera,P.point(s-7.6,lateral*.40,5.25),blend);
  aim=interpolate(aim,P.point(s+5,lateral*.28,-.45),blend);
  $('leader').textContent=P.names[leader.id].toUpperCase()+(leader.finished?' FINISHED':' LEADS');
  $('leaderDot').style.background=P.colors[leader.id];
  $('progress').style.width=clamp(leader.s/P.END*100,0,100)+'%';
  if(world.results.length>=3)results();
 }
}
function render(){
 const d=Math.min(2,devicePixelRatio||1);
 const width=Math.round(canvas.clientWidth*d),height=Math.round(canvas.clientHeight*d);
 if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
 gl.viewport(0,0,width,height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 const ahead=unit(sub(aim,camera)),right=unit(cross(ahead,up)),vertical=unit(cross(right,ahead));
 gl.uniform3fv(uniforms.Eye,camera);gl.uniform3fv(uniforms.Ahead,ahead);
 gl.uniform3fv(uniforms.Right,right);gl.uniform3fv(uniforms.Up,vertical);
 gl.uniform1f(uniforms.Aspect,width/height);
 draw(trackMesh,[0,0,0],1,.25,.83);
 draw(detailMesh);draw(archMesh,[0,0,0],1,1,.88);
 const effects=[];
 function paintObstacle(obstacle,i,hits,glow){
  const beat=reducedMotion?.5:.5+.5*Math.sin(world.time*4+i*1.3);
  const elapsed=world.time-hits[i];
  const hit=reducedMotion?0:clamp(1-elapsed/.40,0,1);
  const tint=interpolate(glow,white,.16*beat+.55*hit);
  const isGate=obstacle.r===undefined;
  const x=isGate?P.gateX(obstacle,world.time):obstacle.x;
  if(isGate){
   draw(slider,P.point(obstacle.s,x,.105),1,1.3,1,tint);
   for(const side of [-1,1])draw(orb,P.point(obstacle.s,x+side*1.14,.26),.19,1.3,1,tint);
  }else{
   draw(orb,P.point(obstacle.s,x,obstacle.r*.75),obstacle.r,1.3,1,tint);
  }
  const radius=isGate?1.32:obstacle.r+.23;
  effects.push({at:P.point(obstacle.s,x,.10),radius,opacity:.24+.16*beat,tint});
  if(hit>0)effects.push({at:P.point(obstacle.s,x,.13),radius:radius+.65*(1-hit),opacity:.72*hit,tint});
 }
 P.pins.forEach((p,i)=>paintObstacle(p,i,world.pinHits,pinGlow));
 P.gates.forEach((g,i)=>paintObstacle(g,i,world.gateHits,gateGlow));
 for(const m of world.marbles){
  gl.bindTexture(gl.TEXTURE_2D,images[m.id]);
  const elapsed=world.time-m.lastImpact;
  const hop=elapsed<.22?.115*Math.sin(Math.PI*elapsed/.22):0;
  const readyRock=mode==='ready'&&m.id===selected?Math.sin(last*.004)*.14:0;
  gl.uniform2f(uniforms.Roll,m.roll+readyRock,m.sideRoll);
  draw(orb,P.point(m.s,m.x,P.BALL+hop),P.BALL,2,1,tint[m.id]);
 if(m.id===selected){
   const point=P.point(m.s,m.x,P.BALL+hop);
   gl.depthMask(false);draw(orb,point,P.BALL+.025,1,.18);gl.depthMask(true);
  }
 }
 // Translucent glass is layered over the opaque marbles and obstacles.
 gl.depthMask(false);
 for(const effect of effects)draw(halo,effect.at,effect.radius,1.3,effect.opacity,effect.tint);
 draw(wallMesh,[0,0,0],1,1,.28);
 draw(railMesh,[0,0,0],1,1,.83);
 gl.depthMask(true);
}
function tick(now){
 const dt=last?Math.min(.08,(now-last)/1000):0;last=now;
 update(dt);render();requestAnimationFrame(tick);
}
$('start').onclick=()=>{timer=2.7;modeIs('countdown');$('count').textContent='3';};
$('again').onclick=reset;
reset();
$('start').disabled=false;$('start').textContent='Start race';
requestAnimationFrame(tick);
})();
