(function(root){
'use strict';
const END=104, RUNOUT=11, HALF=3.6, BALL=.34, STEP=1/120;
const names=['Sunny','Pink','Blue','Lilac','Red','Orange','Mint'];
const colors=['#ffd575','#f37ed0','#7ed7fe','#b49aff','#ff6e84','#fa9d5e','#78deae'];
const pins=[
 {s:29,x:-1.6},{s:31,x:1.35},{s:33,x:-.3},
 {s:66,x:1.65},{s:68,x:-1.4},{s:70,x:.4}
].map(pin=>({...pin,width:.9,length:1.19,height:.46}));
const gates=[{s:43,phase:.5},{s:79,phase:3}]
 .map(gate=>({...gate,width:1.38,length:1.35,height:.44}));
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const mix=(a,b,t)=>a+(b-a)*t;
const trackX=s=>4.1*Math.sin(s*.066)-3.1*Math.sin(s*.128);
const trackY=s=>-s*.15-3.3*(1-Math.exp(-Math.max(s,0)*.092))+1.0*Math.sin(s*.105);
const bank=s=>.24*Math.sin(s*.095-1.2);
function point(s,x=0,h=0){
 const heading=Math.atan2(trackX(s+.08)-trackX(s-.08),.16);
 const tilt=bank(s);
 return [trackX(s)+Math.cos(heading)*x,trackY(s)+x*Math.sin(tilt)+h,s-Math.sin(heading)*x];
}
function gateX(gate,t){return 1.95*Math.sin(t*1.8+gate.phase);}
function profile(obstacle,s,x,center){
 const across=(x-center)/obstacle.width;
 const along=(s-obstacle.s)/obstacle.length;
 return Math.max(0,1-across*across-along*along);
}
function bumpHeight(s,x,time){
 let height=0;
 for(const pin of pins)height+=pin.height*profile(pin,s,x,pin.x)**2;
 for(const gate of gates)height+=gate.height*profile(gate,s,x,gateX(gate,time))**2;
 return height;
}
function create(seed){
 function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
 const order=names.map((_,i)=>i);
 for(let i=6;i>0;i--){const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
 const marbles=order.map((id,lane)=>({
  id,x:(lane-3)*.86,s:1,v:0,vx:(random()-.5)*.75,
  drive:mix(2.65,3.12,random()),lastPin:-1,lastGate:-1,finished:false,
  roll:0,sideRoll:0,lastImpact:-Infinity
 }));
 return {
  marbles,time:0,results:[],podiumAt:null,leaderChanges:0,leader:null
 };
}
function step(w,dt=STEP,coast=false){
 if(w.podiumAt!==null&&!coast)return;
 w.time+=dt;
 const crossed=[];
 for(const m of w.marbles){
  if(m.finished){
   const before=m.s;
   m.s=Math.min(END+RUNOUT-.7,m.s+m.v*dt);
   m.v*=Math.exp(-1.08*dt);
   m.roll+=(m.s-before)/BALL*.42;
   continue;
  }
  const prev=m.s,previousX=m.x;
  const slope=(trackY(m.s-.2)-trackY(m.s+.2))/.4;
  m.v=clamp(m.v+(m.drive+slope*5.1-m.v*.31)*dt,1.4,11);
  m.vx+=(Math.sin(bank(m.s))*-4.4-m.vx*.75)*dt;
  m.x+=m.vx*dt;
  m.s+=m.v*dt;
  for(const [i,p] of pins.entries()){
   const dx=m.x-p.x;
   if(i===m.lastPin||profile(p,m.s,m.x,p.x)<.32)continue;
   m.lastPin=i;
   m.lastImpact=w.time;
   m.v*=.73;
   m.vx+=(Math.sign(dx)||1)*2;
  }
  for(const [i,g] of gates.entries()){
   const center=gateX(g,w.time),dx=m.x-center;
   if(i===m.lastGate||profile(g,m.s,m.x,center)<.26)continue;
   m.lastGate=i;
   m.lastImpact=w.time;
   m.v*=.51;
   m.vx+=(Math.sign(dx)||1)*2.4;
  }
  if(Math.abs(m.x)>HALF-BALL){m.x=Math.sign(m.x)*(HALF-BALL);m.vx*=-.65;}
  // Tie the visual roll to travel, with a slower turn rate so the face stays legible.
  m.roll+=(m.s-prev)/BALL*.42;
  m.sideRoll+=(m.x-previousX)/BALL*.62;
  if(m.s>=END){
   const at=clamp((END-prev)/(m.s-prev),0,1);
   m.finished=true;
   m.finishAt=w.time-dt+at*dt;
   crossed.push({m,at});
  }
 }
 for(let i=0;i<7;i++)for(let j=i+1;j<7;j++){
  const a=w.marbles[i],b=w.marbles[j];if(a.finished||b.finished)continue;
  const dx=b.x-a.x,dz=b.s-a.s,d=Math.hypot(dx,dz);
  if(d<.001||d>=BALL*2)continue;
  const nx=dx/d,nz=dz/d;
  const overlap=(BALL*2-d)/2;
  a.x-=nx*overlap;b.x+=nx*overlap;a.s-=nz*overlap;b.s+=nz*overlap;
  const rel=(b.vx-a.vx)*nx+(b.v-a.v)*nz;
  if(rel<0){const impulse=-.58*rel;a.vx-=nx*impulse;b.vx+=nx*impulse;a.v-=nz*impulse;b.v+=nz*impulse;}
 }
 for(const m of w.marbles)m.x=clamp(m.x,-HALF+BALL,HALF-BALL);
 crossed.sort((a,b)=>a.at-b.at);for(const {m} of crossed)w.results.push(m);
 if(w.podiumAt===null&&w.results.length>=3)w.podiumAt=w.results[2].finishAt;
 const lead=w.results[0]||w.marbles.reduce((a,b)=>a.s>b.s?a:b);
 if(w.leader!==null&&w.leader!==lead.id)w.leaderChanges++;
 w.leader=lead.id;
}
const api={END,RUNOUT,HALF,BALL,STEP,names,colors,pins,gates,point,gateX,bumpHeight,create,step};
if(typeof module!=='undefined')module.exports=api;
else root.PrismRace=api;
})(typeof window==='undefined'?globalThis:window);
