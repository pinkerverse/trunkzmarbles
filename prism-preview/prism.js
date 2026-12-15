'use strict';
(() => {
const P=window.PrismRace;
const $=id=>document.getElementById(id);
const canvas=$('scene');
const gl=canvas.getContext('webgl',{alpha:false,antialias:true});
if(!gl){$('start').textContent='3D unavailable in this browser';return;}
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
// Both the track shader and the marbles use the same obstacle dimensions.
const glNumber=n=>Number(n).toFixed(4);
function moundShader(obstacle,center){
 const {s,width,length,height}=obstacle;
 return `relief+=mound(vec2(${center},${glNumber(s)}),vec2(${glNumber(width)},${glNumber(length)}),${glNumber(height)});`;
}
const mounds=[
 ...P.pins.map(pin=>moundShader(pin,glNumber(pin.x))),
 ...P.gates.map((gate,index)=>moundShader(gate,index===0?'uGateCenters.x':'uGateCenters.y')),
 moundShader({...P.vortex,height:-P.vortex.depth},'0.')
].join('\n');
const program=gl.createProgram();
gl.attachShader(program,shader(gl.VERTEX_SHADER,`
 precision ${precision} float;
 attribute vec3 aPos,aNormal,aColor;
 attribute vec2 aTrack;
 uniform vec2 uGateCenters;
 uniform vec3 uEye,uRight,uUp,uAhead,uOffset;
 uniform float uAspect,uScale,uPixelRatio,uMaterial;
 varying vec3 vPos,vNormal,vColor;
 varying float vDepth,vDistance,vRelief,vLane;
 vec3 mound(vec2 center,vec2 radius,float height){
  vec2 q=(aTrack-center)/radius;
  float falloff=max(0.,1.-dot(q,q));
  return vec3(-4.*height*falloff*q/radius,height*falloff*falloff);
 }
 void main(){
  vPos=aPos*uScale+uOffset;
  vec3 relief=vec3(0.);
  if(uMaterial<2.5&&abs(aTrack.x)<3.59){
   ${mounds}
  }
  vPos.y+=relief.z;
  vNormal=aNormal+vec3(-relief.x,0.,-relief.y);
  vColor=aColor;vRelief=relief.z;
  vec3 d=vPos-uEye;
  vec3 view=vec3(dot(d,uRight),dot(d,uUp),dot(d,uAhead));
  vDepth=view.z;vDistance=aTrack.y;vLane=aTrack.x;
  gl_Position=vec4(view.x*1.28/uAspect,view.y*1.28,view.z*1.001-.14,view.z);
  gl_PointSize=clamp(43./max(view.z,1.),1.3,6.5)*uPixelRatio;
 }
`));
gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`
 precision ${precision} float;
 uniform vec3 uEye,uRight,uUp,uTint;
 uniform vec2 uRoll;
 uniform sampler2D uImage;
 uniform float uMaterial,uAlpha;
 varying vec3 vPos,vNormal,vColor;
 varying float vDepth,vDistance,vRelief,vLane;
 void main(){
  if(uMaterial>2.5){
   float distanceFromHole=length(vec2(vLane,vDistance-${glNumber(P.vortex.s)}));
   if(uTint.x>0.&&distanceFromHole<${glNumber(P.vortex.hole)})discard;
   float fade=1.-smoothstep(.08,1.,length(vColor.xy));
   gl_FragColor=vec4(.021,.025,.042,vColor.z*fade*fade);
   return;
  }
  if(uMaterial<-.5){
   float r=length(gl_PointCoord-.5)*2.;
   float glow=1.-smoothstep(.15,1.,r);
   gl_FragColor=vec4(vColor,glow*clamp(max(vColor.r,max(vColor.g,vColor.b)),0.,1.));
   return;
  }
  vec3 n=normalize(vNormal);
  vec3 light=normalize(vec3(-.45,.88,-.35));
  vec3 eye=normalize(uEye-vPos);
  float diffuse=max(0.,dot(n,light));
  float rim=pow(1.-max(0.,dot(n,eye)),2.5);
  float shine=pow(max(0.,dot(n,normalize(light+eye))),30.);
  float opacity=uAlpha;
  vec3 rgb=vColor*(.54+.42*diffuse)+vec3(.14,.15,.2)*rim+shine*.32;
  if(uMaterial>1.5){
   vec3 local=vec3(dot(n,uRight),dot(n,uUp),dot(n,normalize(cross(uRight,uUp))));
   local.yz=mat2(cos(uRoll.x),sin(uRoll.x),-sin(uRoll.x),cos(uRoll.x))*local.yz;
   local.xz=mat2(cos(uRoll.y),sin(uRoll.y),-sin(uRoll.y),cos(uRoll.y))*local.xz;
   vec2 uv=.5+vec2(local.x*(local.z<0.?-1.:1.),-local.y)*.49;
   vec4 face=texture2D(uImage,uv);
   vec3 body=mix(uTint,face.rgb,smoothstep(.18,.92,face.a)*smoothstep(.12,.48,abs(local.z)));
   rgb=body*(.67+.38*diffuse)+rim*.23+shine*.26;

  }else if(uMaterial>.5){
   rgb=vColor*(.82+.18*diffuse)+vec3(.14)*rim;
  }else if(uMaterial>.1){
   float satin=.065*sin(vPos.x*.52+vPos.z*.06)+.09*rim;
   // Transverse inlays live in the deck material, so they pass smoothly beneath the camera.
   float phase=fract(vDistance/2.6+.35);
   float stripe=smoothstep(.04,.08,phase)*(1.-smoothstep(.17,.22,phase));
   float fine=smoothstep(.27,.30,phase)*(1.-smoothstep(.33,.37,phase));
   float detail=1.-smoothstep(20.,40.,vDepth);
   float inlay=1.-smoothstep(.07,.38,abs(vRelief));
   vec2 bowl=vec2(vLane/${glNumber(P.vortex.width)},(vDistance-${glNumber(P.vortex.s)})/${glNumber(P.vortex.length)});
   float radius=length(bowl);
   opacity=mix(opacity,1.,1.-smoothstep(.75,1.09,radius));
   // A clear channel in the frosted top reveals the marbles on the chute underneath.
   float channelWidth=1.-smoothstep(.78,1.46,abs(vLane));
   float channelLength=smoothstep(${glNumber(P.vortex.s-1.25)},${glNumber(P.vortex.s-.28)},vDistance);
   float windowMask=channelWidth*channelLength*(1.-step(${glNumber(P.vortex.lip)},vDistance));
   opacity=mix(opacity,.39,windowMask);
   float holeDistance=length(vec2(vLane,vDistance-${glNumber(P.vortex.s)}));
   if(holeDistance<${glNumber(P.vortex.hole)})discard;
   float angle=atan(bowl.y,bowl.x);
   float sweep=.5+.5*cos(2.*angle+radius*12.);
   float polish=sweep*sweep*(1.-smoothstep(.78,.99,radius));
   float basin=1.-smoothstep(.19,1.,radius);
   rgb=mix(rgb,rgb*vec3(.54,.64,.76),basin*.75);
   rgb+=vec3(.62,.70,.83)*polish*.078;
   float polishedRim=1.-smoothstep(${glNumber(P.vortex.hole+.075)},${glNumber(P.vortex.hole+.17)},holeDistance);
   rgb=mix(rgb,vec3(.55,.61,.69),polishedRim*.43);
   rgb+=vec3(.91,1.,1.13)*(satin+detail*inlay*(stripe*.077+fine*.035));
   rgb=mix(rgb,rgb*vec3(.90,.96,1.07)+shine*.21,smoothstep(0.,.35,vRelief));
   opacity*=.5;
  }
  float haze=smoothstep(27.,78.,vDepth);
  gl_FragColor=vec4(mix(rgb,vec3(.021,.020,.034),haze),opacity*(1.-haze*.35));
 }
`));
gl.linkProgram(program);
if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
gl.useProgram(program);
const attrs=['aPos','aNormal','aColor','aTrack'].map(name=>gl.getAttribLocation(program,name));
const uniforms=Object.fromEntries(['Eye','Right','Up','Ahead','Offset','Aspect','Scale','PixelRatio','Tint','Image','Material','Alpha','Roll','GateCenters'].map(name=>[name,gl.getUniformLocation(program,'u'+name)]));
attrs.forEach(loc=>gl.enableVertexAttribArray(loc));
gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);
gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
gl.clearColor(.02,.019,.031,1);

const up=[0,1,0],white=[1,1,1];
function vertex(list,point,normal,color,track=[P.HALF+1,0]){list.push(...point,...normal,...color,...track);}
function quad(list,points,normal,color,tracks=[]){
 for(const i of [0,1,2,0,2,3])vertex(list,points[i],normal,color,tracks[i]);
}
function mesh(vertices){
 const buffer=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
 return {buffer,count:vertices.length/11};
}
function draw(m,offset=[0,0,0],scale=1,material=0,alpha=1,tint=white,primitive=gl.TRIANGLES){
 gl.bindBuffer(gl.ARRAY_BUFFER,m.buffer);
 attrs.forEach((loc,i)=>gl.vertexAttribPointer(loc,i===3?2:3,gl.FLOAT,false,44,i*12));
 gl.uniform3fv(uniforms.Offset,offset);gl.uniform1f(uniforms.Scale,scale);
 gl.uniform1f(uniforms.Material,material);gl.uniform1f(uniforms.Alpha,alpha);
 gl.uniform3fv(uniforms.Tint,tint);gl.drawArrays(primitive,0,m.count);
}
function strip(list,start,end,left,right,height,colorAt){
 for(let s=start;s<end;s+=.35){
  const next=Math.min(s+.35,end),p=P.point;
  quad(list,[p(s,left,height),p(s,right,height),p(next,right,height),p(next,left,height)],up,colorAt(s));
 }
}
const deck=[],wallFaces=[],wallCaps=[],details=[];
const half=P.HALF;
const bumps=[...P.pins,...P.gates,P.vortex];
const upperEnd=P.vortex.lip-.012;
const spans=[[-6,upperEnd]];
let spanStart=P.vortex.lip;
for(const jump of P.jumps){
 spans.push([spanStart,jump.takeoff]);
 spanStart=jump.land;
}
spans.push([spanStart,P.END+P.RUNOUT]);
for(const [start,end] of spans)for(let s=start;s<end;s+=.24){
 const next=Math.min(s+.24,end),p=P.point;
 // Subdivide across the track only where the surface can be raised.
 const columns=bumps.some(b=>s<b.s+b.length&&next>b.s-b.length)?32:1;
 const light=.62+.055*Math.sin(s*.47);
 const color=[light+.07,light+.075,light+.12];
 for(let i=0;i<columns;i++){
  const left=-half+2*half*i/columns,right=-half+2*half*(i+1)/columns;
  quad(deck,[p(s,left),p(s,right),p(next,right),p(next,left)],up,color,
   [[left,s],[right,s],[right,next],[left,next]]);
 }
}
for(const side of [-1,1]){
 for(const [start,end] of spans)for(let s=start;s<end;s+=.35){
  const p=P.point,inner=side*half,outer=inner+side*.19,next=Math.min(s+.35,end);
  const h=.48;
  quad(deck,[p(s,outer,0),p(next,outer,0),p(next,outer,-.28),p(s,outer,-.28)],[side,.1,0],[.52,.55,.63]);
  quad(wallFaces,[p(s,inner,0),p(next,inner,0),p(next,inner,h),p(s,inner,h)],[-side,0,0],[.67,.75,.84]);
  quad(wallFaces,[p(s,outer,0),p(next,outer,0),p(next,outer,h),p(s,outer,h)],[side,0,0],[.69,.76,.83]);
  quad(wallCaps,[p(s,inner,h),p(s,outer,h),p(next,outer,h),p(next,inner,h)],up,[.94,.97,1]);
 }
 for(const [start,end] of spans)strip(details,Math.max(8,start),Math.min(P.END-3,end),side*3.43,side*3.46,.01,()=>[.81,.8,.88]);
}
for(let s=5;s<P.END;s+=5){
 if(!spans.some(([from,to])=>s>=from&&s+.12<to))continue;
 for(const x of [-3.46,3.32])quad(details,[P.point(s,x,.017),P.point(s,x+.13,.017),P.point(s+.12,x+.13,.017),P.point(s+.12,x,.017)],up,[1,.96,1]);
}
for(let j=0;j<2;j++)for(let i=0;i<14;i++){
 const left=-half+i*half/7,right=left+half/7,s=P.END+j*.36;
 quad(details,[P.point(s,left,.026),P.point(s,right,.026),P.point(s+.36,right,.026),P.point(s+.36,left,.026)],up,(i+j)%2?[.14,.12,.23]:[.98,.97,1]);
}
function jumpTrim(){
 const trim=[];
 for(const jump of P.jumps){
  // The satin lip and landing seam give the open gap a visible edge from the chase camera.
  const start=jump.takeoff-.24,end=jump.takeoff;
  strip(trim,start,end,-half,half,.021,()=>[.91,.92,.97]);
  strip(trim,jump.land,jump.land+.24,-half,half,.021,()=>[.76,.81,.88]);
  const p=P.point;
  for(const s of [jump.takeoff,jump.land]){
   quad(trim,[p(s,-half,0),p(s,half,0),p(s,half,-.28),p(s,-half,-.28)],[0,0,1],[.53,.61,.73]);
  }
 }
 return mesh(trim);
}

function boostGeometry(){
 const base=[],arrows=[];
 for(const pad of P.boosts){
  const left=pad.x-pad.half,right=pad.x+pad.half;
  strip(base,pad.start,pad.end,left,right,.022,()=>[.065,.072,.089]);
  for(const x of [left,right-.055]){
   strip(arrows,pad.start,pad.end,x,x+.055,.033,()=>[.63,.70,.77]);
  }
  for(let row=0;row<3;row++){
   const s=pad.start+.4+row*.83;
   for(const side of [-1,1]){
    const edge=pad.x+side*.89,p=P.point;
    quad(arrows,[p(s,edge,.034),p(s+.37,pad.x,.034),p(s+.54,pad.x,.034),p(s+.16,edge,.034)],up,[.94,.97,1]);
   }
  }
 }
 return {base:mesh(base),arrows:mesh(arrows)};
}

function launchGateGeometry(){
 const posts=[],leaves=[];
 const s=P.launchGate.s;
 for(const side of [-1,1]){
  const leaf=[];
  const left=side<0?-half:0,right=side<0?0:half;
  const p=(x,h,depth=0)=>P.point(s+depth,x,h);
  const top=.42,back=.18;
  quad(leaf,[p(left,0),p(right,0),p(right,top),p(left,top)],[0,0,-1],[.60,.64,.72]);
  quad(leaf,[p(left,top),p(right,top),p(right,top,back),p(left,top,back)],up,[.88,.90,.96]);
  quad(leaf,[p(left,.29,-.005),p(right,.29,-.005),p(right,.34,-.005),p(left,.34,-.005)],
   [0,0,-1],[.93,.95,1]);
  leaves.push({side,mesh:mesh(leaf)});
  const inner=side*half,outer=side*(half+.16);
  const height=P.launchGate.lift+top+.05;
  quad(posts,[p(inner,0),p(outer,0),p(outer,height),p(inner,height)],[0,0,-1],[.64,.68,.77]);
  quad(posts,[p(inner,0),p(inner,0,back+.13),p(inner,height,back+.13),p(inner,height)],
   [-side,0,0],[.37,.43,.54]);
 }
 return {posts:mesh(posts),leaves};
}

function drainGeometry(){
 const throat=[],chute=[];
 const v=P.vortex;
 const throatPoint=(theta,extra=0)=>{
  const x=Math.cos(theta)*v.hole,s=v.s+Math.sin(theta)*v.hole;
  return P.point(s,x,P.bumpHeight(s,x,0)+extra);
 };
 for(let i=0;i<40;i++){
  const a=i*Math.PI/20,b=(i+1)*Math.PI/20;
  quad(throat,[throatPoint(a),throatPoint(b),throatPoint(b,-.42),throatPoint(a,-.42)],
   [-Math.cos(a),0,-Math.sin(a)],[.24,.28,.34]);
 }
 const floor=(s,x)=>P.point(s,x,P.chuteSurface(s));
 for(let s=v.s-.85;s<upperEnd;s+=.15){
  const next=Math.min(upperEnd,s+.15),a=P.chuteHalfWidth(s),b=P.chuteHalfWidth(next);
  quad(chute,[floor(s,-a),floor(s,a),floor(next,b),floor(next,-b)],up,[.47,.53,.63]);
 }
 const cap=(x,h)=>P.point(upperEnd,x,h);
 quad(throat,[cap(-P.HALF,0),cap(P.HALF,0),cap(P.HALF,-.17),cap(-P.HALF,-.17)],[0,0,1],[.47,.53,.65]);
 return {throat:mesh(throat),chute:mesh(chute)};
}

const trackMesh=mesh(deck),wallMesh=mesh(wallFaces),railMesh=mesh(wallCaps);
const detailMesh=mesh(details),pads=boostGeometry(),drain=drainGeometry(),jumpEdges=jumpTrim();
const launch=launchGateGeometry();
const shadowMesh=mesh([]);
function sphere(){
 const v=[];
 const point=(i,j)=>{const a=i*Math.PI/16,b=j*Math.PI*2/24;return [Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];};
 for(let i=0;i<16;i++)for(let j=0;j<24;j++){
  const ps=[point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1)];
  for(const k of [0,1,2,0,2,3])vertex(v,ps[k],ps[k],[.91,.9,.98]);
 }
 return mesh(v);
}
const orb=sphere();
const sparks={buffer:gl.createBuffer(),count:0};
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const celebrationSeconds=reducedMotion?.8:1.65;

function burst(vertices,origin,elapsed,color,phase){
 if(elapsed<0||elapsed>1.4)return;
 const life=1-elapsed/1.4;
 for(let i=0;i<42;i++){
  const angle=i*2.399963+phase;
  const y=-1+2*(i+.5)/42,across=Math.sqrt(1-y*y);
  const speed=2.15+(i%7)*.18;
  const reach=speed*(1-Math.exp(-elapsed*2.4));
  const point=[
   origin[0]+Math.cos(angle)*across*reach,
   origin[1]+y*reach-1.05*elapsed*elapsed,
   origin[2]+Math.sin(angle)*across*reach
  ];
  const sparkColor=interpolate(color,white,i%5===0?.71:.18).map(c=>c*life);
  vertex(vertices,point,up,sparkColor);
 }
}

function fireworks(){
 if(reducedMotion||!world.results.length)return;
 const vertices=[];
 for(const [place,marble] of world.results.slice(0,3).entries()){
  const elapsed=world.time-marble.finishAt;
  const side=place%2===0?-1:1;
  burst(vertices,P.point(P.END+2+place*.7,side*2.5,3.25+place*.43),elapsed,tint[marble.id],place);
  if(place===2)burst(vertices,P.point(P.END+4,2.3,4.15),elapsed-.27,[.78,.83,1],2.1);
 }
 if(!vertices.length)return;
 gl.bindBuffer(gl.ARRAY_BUFFER,sparks.buffer);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.DYNAMIC_DRAW);
 sparks.count=vertices.length/11;
 gl.depthMask(false);
 draw(sparks,[0,0,0],1,-1,1,white,gl.POINTS);
 gl.depthMask(true);
}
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
let selected=-1,world,mode,camera,aim,timer=0,last=0,accumulator=0,bowlHoldUntil=null;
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
 world=P.create(seed());selected=-1;timer=0;accumulator=0;bowlHoldUntil=null;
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
  while(accumulator>=P.STEP){P.step(world,P.STEP,true);accumulator-=P.STEP;}
  const leader=world.marbles.find(p=>p.id===world.leader)||world.marbles[0];
  const sorted=world.marbles.slice().sort((a,b)=>b.s-a.s);
  const pack=sorted.slice(0,3);
  const s=clamp(pack.reduce((n,m)=>n+m.s,0)/pack.length,1,P.END);
  const lateral=pack.reduce((n,m)=>n+m.x,0)/pack.length;
  const showBowl=leader.s>=P.vortex.entry-5&&(bowlHoldUntil===null||world.time<bowlHoldUntil);
  if(showBowl&&world.vortexExits.length>=2&&bowlHoldUntil===null)bowlHoldUntil=world.time+.47;
  const chaseEye=P.point(s-7.6,lateral*.40,5.25);
  const chaseAim=P.point(s+5,lateral*.28,-.45);
  const bowlEye=P.point(P.vortex.s-6.3,0,12.6);
  const bowlAim=P.point(P.vortex.s+1.25,0,-.57);
  const blend=1-Math.exp(-dt*(showBowl?3.2:4.1));
  camera=interpolate(camera,showBowl?bowlEye:chaseEye,blend);
  aim=interpolate(aim,showBowl?bowlAim:chaseAim,blend);
  $('leader').textContent=P.names[leader.id].toUpperCase()+(leader.finished?' FINISHED':' LEADS');
  $('leaderDot').style.background=P.colors[leader.id];
  $('progress').style.width=clamp(leader.s/P.END*100,0,100)+'%';
  if(world.podiumAt!==null&&world.time-world.podiumAt>=celebrationSeconds)results();
 }
}
function paintMarble(m,trace){
  gl.bindTexture(gl.TEXTURE_2D,images[m.id]);
  const elapsed=world.time-m.lastImpact;
  const hop=elapsed<.22?.055*Math.sin(Math.PI*elapsed/.22):0;
  const height=P.BALL+(trace.surface??P.bumpHeight(trace.s,trace.x,world.time))+hop;
  const position=m.flight?P.jumpPosition(m):P.point(trace.s,trace.x,height);
  const readyRock=mode==='ready'&&m.id===selected?Math.sin(last*.004)*.14:0;
  gl.uniform2f(uniforms.Roll,m.roll+readyRock,m.sideRoll);
  draw(orb,position,P.BALL,2,1,tint[m.id]);
  if(m.id===selected){
   gl.depthMask(false);draw(orb,position,P.BALL+.025,1,.18);gl.depthMask(true);
  }
}
function belowDeck(trace){
 return trace.surface!==undefined&&trace.s<P.vortex.lip;
}
function paintShadows(positions,onChute){
 const vertices=[];
 for(const {marble,trace} of positions){
  if(marble.flight||belowDeck(trace)!==onChute)continue;
  const {s,x}=trace;
  const ground=onChute?P.chuteSurface(s):P.bumpHeight(s,x,world.time);
  const lift=Math.max(0,(trace.surface??ground)-ground);
  const opacity=.43*(1-clamp(lift/.8,0,1));
  if(opacity===0)continue;
  const radius=P.BALL*(1.75+lift);
  // Sample the surface around the ball so the shadow follows the bank and bowl.
  for(const u of [-1,0])for(const v of [-1,0]){
   const corners=[[u,v],[u+1,v],[u+1,v+1],[u,v+1]];
   for(const i of [0,1,2,0,2,3]){
    const [a,b]=corners[i];
    let along=s+b*radius;
    if(!onChute)along=s<P.vortex.lip?Math.min(along,upperEnd):Math.max(along,P.vortex.lip);
    const width=onChute?P.chuteHalfWidth(along):P.HALF;
    const lane=clamp(x+a*radius,-width,width);
    const height=onChute?P.chuteSurface(along):P.bumpHeight(along,lane,world.time);
    vertex(vertices,P.point(along,lane,height+.016),up,[a,b,opacity],[lane,along]);
   }
  }
 }
 if(!vertices.length)return;
 gl.bindBuffer(gl.ARRAY_BUFFER,shadowMesh.buffer);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.DYNAMIC_DRAW);
 shadowMesh.count=vertices.length/11;
 gl.depthMask(false);
 draw(shadowMesh,[0,0,0],1,3,1,[onChute?0:1,0,0]);
 gl.depthMask(true);
}
function render(){
 const d=Math.min(2,devicePixelRatio||1);
 const width=Math.round(canvas.clientWidth*d),height=Math.round(canvas.clientHeight*d);
 if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
 gl.viewport(0,0,width,height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 const ahead=unit(sub(aim,camera)),right=unit(cross(ahead,up)),vertical=unit(cross(right,ahead));
 gl.uniform3fv(uniforms.Eye,camera);gl.uniform3fv(uniforms.Ahead,ahead);
 gl.uniform3fv(uniforms.Right,right);gl.uniform3fv(uniforms.Up,vertical);
 gl.uniform1f(uniforms.Aspect,width/height);gl.uniform1f(uniforms.PixelRatio,d);
 gl.uniform2f(uniforms.GateCenters,...P.gates.map(g=>P.gateX(g,world.time)));
 const positions=world.marbles.map(marble=>({marble,trace:marble.orbit?P.vortexPose(marble,world.time):marble}));
 draw(drain.chute,[0,0,0],1,0,.5);draw(drain.throat,[0,0,0],1,0,.5);
 // Composite the lower marbles first so the glass can transmit their color.
 paintShadows(positions,true);
 for(const {marble,trace} of positions){
  if(belowDeck(trace))paintMarble(marble,trace);
 }
 draw(trackMesh,[0,0,0],1,.25,.90);
 draw(detailMesh);draw(jumpEdges,[0,0,0],1,1);
 draw(pads.base,[0,0,0],1,1,.86);
 draw(pads.arrows,[0,0,0],1,1);
 draw(launch.posts);
 for(const leaf of launch.leaves)draw(leaf.mesh,[0,P.launchGateLift(world,leaf.side),0],1,1);
 paintShadows(positions,false);
 for(const {marble,trace} of positions){
  if(!belowDeck(trace))paintMarble(marble,trace);
 }
 // Translucent glass walls are layered over the marbles.
 gl.depthMask(false);
 draw(wallMesh,[0,0,0],1,1,.14);
 draw(railMesh,[0,0,0],1,1,.415);
 gl.depthMask(true);
 if(mode==='racing')fireworks();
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
