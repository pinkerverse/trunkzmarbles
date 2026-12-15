(function(root){
'use strict';
const END=312, RUNOUT=11, HALF=3.6, BALL=.34, STEP=1/120;
const names=['Sunny','Pink','Blue','Lilac','Red','Orange','Mint'];
const colors=['#ffd575','#f37ed0','#7ed7fe','#b49aff','#ff6e84','#fa9d5e','#78deae'];
const pins=[
 {s:29,x:-1.6},{s:31,x:1.35},{s:33,x:-.3},
 {s:66,x:1.65},{s:68,x:-1.4},{s:70,x:.4},
 {s:143,x:.9},{s:146,x:-1.48},{s:150,x:.12},
 {s:213,x:-.92},{s:216,x:1.4},{s:219,x:-.4},
 {s:282,x:1.1},{s:284.8,x:-1.4},{s:287,x:.5}
].map(pin=>({...pin,width:.9,length:1.19,height:.46}));
const gates=[{s:43,phase:.5},{s:79,phase:3}]
 .map(gate=>({...gate,width:1.38,length:1.35,height:.44}));
const vortex={s:55.7,entry:51.3,lip:60.6,exit:61.05,width:3.42,length:4.15,depth:1.4,hole:.72,drop:2.23};
const launchGate={s:275,hold:1.25,stagger:.14,liftTime:.28,lift:1.18};
const boosts=[
 {start:22.1,end:25.1,x:1.32,half:1.25},
 {start:88.5,end:91.8,x:-1.32,half:1.25},
 {start:111,end:114.5,x:1.25,half:1.25},
 {start:173,end:176.5,x:-1.12,half:1.55},
 {start:241,end:245,x:.7,half:1.45},
 {start:275.03,end:278.4,x:-1.8,half:1.65,launchSpeed:12.8},
 {start:275.03,end:278.4,x:1.8,half:1.65,launchSpeed:12.8},
 {start:294,end:297.6,x:1.28,half:1.25}
];
const jumps=[
 {takeoff:119,land:126.2,ramp:4.1,lift:.93,arc:1.05},
 {takeoff:187,land:195.8,ramp:4.9,lift:1.18,arc:1.46},
 {takeoff:257,land:264.6,ramp:4.4,lift:.99,arc:1.24}
];
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const mix=(a,b,t)=>a+(b-a)*t;
function trackX(s){
 const extra=Math.max(0,s-102);
 const blend=1-Math.exp(-extra*.052);
 return 4.1*Math.sin(s*.066)-3.1*Math.sin(s*.128)+blend*(3.1*Math.sin(extra*.094)+2.5*Math.sin(extra*.039));
}
function trackCurvature(s){
 const center=trackX(s),back=trackX(s-.2),ahead=trackX(s+.2);
 const tangent=(ahead-back)/.4;
 return (ahead+back-2*center)/(.04*(1+tangent*tangent)**1.5);
}
function lowerDeck(s){
 if(s<vortex.lip)return 0;
 const progress=clamp((s-vortex.lip)/17,0,1);
 return vortex.drop*(1-progress*progress*(3-2*progress));
}
function trackY(s){
 const extra=Math.max(0,s-100);
 let y=-s*.15-3.3*(1-Math.exp(-Math.max(s,0)*.092))+Math.sin(s*.105)-lowerDeck(s);
 y+=(1-Math.exp(-extra*.08))*1.25*Math.sin(extra*.13);
 for(const jump of jumps){
  if(s>=jump.takeoff-jump.ramp&&s<=jump.takeoff){
   y+=jump.lift*((s-jump.takeoff+jump.ramp)/jump.ramp)**2;
  }
 }
 return y;
}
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
 let height=s<vortex.lip?-vortex.depth*profile(vortex,s,x,0)**2:0;
 for(const pin of pins)height+=pin.height*profile(pin,s,x,pin.x)**2;
 for(const gate of gates)height+=gate.height*profile(gate,s,x,gateX(gate,time))**2;
 return height;
}
function chuteSurface(s){
 if(s>=vortex.lip)return 0;
 return -vortex.drop+.56*Math.max(0,1-(s-vortex.s)/2.15)**2;
}
function chuteHalfWidth(s){
 return mix(.8,HALF,clamp((s-vortex.s)/(vortex.lip-vortex.s),0,1)**1.65);
}
const INLET_TIME=.37, DRAIN_GRAVITY=19;
const RIM=.91, DRAIN_RADIUS=.105;
function enterVortex(w,m){
 const angle=-Math.PI/2+clamp(m.x/vortex.width,-1,1)*.84+.25;
 const radius=.77+.11*Math.abs(m.x)/vortex.width;
 const momentum=clamp(m.v*.137+m.vx*.09,.76,1.47)*radius**2;
 // Entering across the slope scrubs more speed than arriving tangent to the rim.
 const drag=1.1*clamp(1.06-m.vx*.12-m.x*.095,.70,1.46);
 m.orbit={
  entryX:m.x,entryS:m.s,entryVX:m.vx,entryVS:m.v,
  arrival:w.time,angle,radius,radialSpeed:-.10,momentum,
  drag
 };
}

function bowlPoint(radius,angle){
 return {
  x:Math.cos(angle)*vortex.width*radius,
  s:vortex.s+Math.sin(angle)*vortex.length*radius
 };
}
function inletCurve(from,to,startSpeed,endSpeed,t){
 const t2=t*t,t3=t2*t;
 return (2*t3-3*t2+1)*from+(t3-2*t2+t)*startSpeed*INLET_TIME
  +(-2*t3+3*t2)*to+(t3-t2)*endSpeed*INLET_TIME;
}
function vortexPose(m,time){
 const o=m.orbit;
 if(o.drain){
  const {x,s,y}=o.drain;
  return {x,s,surface:y-point(s,x)[1]};
 }
 const position=bowlPoint(o.radius,o.angle);
 const t=clamp((time-o.arrival)/INLET_TIME,0,1);
 if(t>=1)return position;
 const turnSpeed=o.momentum/(o.radius*o.radius);
 const c=Math.cos(o.angle),n=Math.sin(o.angle);
 return {
  x:inletCurve(o.entryX,position.x,o.entryVX,vortex.width*(c*o.radialSpeed-n*o.radius*turnSpeed),t),
  s:inletCurve(o.entryS,position.s,o.entryVS,vortex.length*(n*o.radialSpeed+c*o.radius*turnSpeed),t)
 };
}
function moveThroughVortex(w,m,dt){
 const o=m.orbit;
 if(!o.drain){
  if(w.time-o.arrival<INLET_TIME){m.roll+=dt*m.v*.42/BALL;return;}
  const radius=o.radius;
  const angularSpeed=o.momentum/(radius*radius);
  if(o.readyAt===undefined){
   // Gravity pulls along the bowl's slope. Angular momentum keeps the marble
   // on the outer bank until friction slows it enough to reach the drain.
   const slope=8.4*radius*(1-radius*radius);
   o.radialSpeed+=(radius*angularSpeed**2-slope-1.12*o.radialSpeed)*dt;
   o.radius=clamp(radius+o.radialSpeed*dt,DRAIN_RADIUS,RIM);
   if(o.radius===RIM&&o.radialSpeed>0)o.radialSpeed*=-.32;
   o.momentum*=Math.exp(-o.drag*dt);
   o.angle+=angularSpeed*dt;
   if(o.radius===DRAIN_RADIUS)o.readyAt=w.time;
   m.roll+=dt*Math.hypot(o.radialSpeed,radius*angularSpeed)*vortex.width*.42/BALL;
  }
  return;
 }
 const d=o.drain;
 const prevS=d.s,prevX=d.x;
 if(d.grounded){
  const slope=chuteSlope(d.s,d.x);
  d.vs+=(DRAIN_GRAVITY*slope/(1+slope*slope)-.22*d.vs)*dt;
  d.vx+=(-3.1*Math.sin(bank(d.s))-.64*trackCurvature(d.s)*d.vs**2-1.1*d.vx)*dt;
  d.s+=d.vs*dt;
  const limit=chuteHalfWidth(d.s)-BALL;
  d.x=clamp(d.x+d.vx*dt,-limit,limit);
  if(Math.abs(d.x)===limit&&d.x*d.vx>0)d.vx*=-.26;
  d.y=point(d.s,d.x,chuteSurface(d.s))[1];
 }else{
  d.x+=d.vx*dt;
  d.s+=d.vs*dt;
  d.y+=d.vy*dt-.5*DRAIN_GRAVITY*dt*dt;
  d.vy-=DRAIN_GRAVITY*dt;
  // The rounded throat redirects sideways momentum as the marble drops.
  const radius=Math.hypot(d.x,d.s-vortex.s);
  const roundedLip=.08*clamp(1-(d.entryY-d.y)/.22,0,1);
  const clearance=vortex.hole-BALL+roundedLip;
  if(radius>clearance){
   const nx=d.x/radius,ns=(d.s-vortex.s)/radius;
   d.x=nx*clearance;d.s=vortex.s+ns*clearance;
   const outward=Math.max(0,d.vx*nx+d.vs*ns);
   d.vx-=1.26*outward*nx;d.vs-=1.26*outward*ns;
  }
  const floor=point(d.s,d.x,chuteSurface(d.s))[1];
  if(d.y<=floor){
   const slope=chuteSlope(d.s,d.x);
   // The sloped floor turns part of the impact into forward roll.
   d.vs=(d.vs-d.vy*slope)/(1+slope*slope);
   d.y=floor;d.grounded=true;
  }
 }
 m.roll+=(d.s-prevS)*.42/BALL;
 m.sideRoll+=(d.x-prevX)*.62/BALL;
 if(d.s<vortex.exit)return;
 m.orbit=null;
 m.inVortexDone=true;
 m.x=d.x;
 m.s=d.s;
 m.v=d.vs;
 m.vx=d.vx;
 w.vortexExits.push(m.id);
}

function chuteSlope(s,x){
 const before=s-.02,after=s+.02;
 return (point(before,x,chuteSurface(before))[1]-point(after,x,chuteSurface(after))[1])/.04;
}

function startDrain(orbit){
 const {x,s,vx,vs}=bowlBody(orbit);
 const surface=(along,lane)=>point(along,lane,-vortex.depth*profile(vortex,along,lane,0)**2)[1];
 const y=surface(s,x);
 const vy=(surface(s+vs*.01,x+vx*.01)-surface(s-vs*.01,x-vx*.01))/.02;
 orbit.drain={x,s,y,vx,vs,vy,entryY:y,grounded:false};
}

function bowlBody(orbit){
 const {angle,radius,radialSpeed,momentum}=orbit;
 const cos=Math.cos(angle),sin=Math.sin(angle);
 const tangential=momentum/radius;
 const position=bowlPoint(radius,angle);
 return {
  orbit,...position,
  vx:vortex.width*(radialSpeed*cos-tangential*sin),
  vs:vortex.length*(radialSpeed*sin+tangential*cos)
 };
}

function storeBowlBody(body,time){
 const {orbit,x,s,vx,vs}=body;
 const u=x/vortex.width,v=(s-vortex.s)/vortex.length;
 const angle=Math.atan2(v,u);
 const radius=clamp(Math.hypot(u,v),.045,RIM);
 const cos=Math.cos(angle),sin=Math.sin(angle);
 const dx=vx/vortex.width,ds=vs/vortex.length;
 orbit.angle=angle;
 orbit.radius=radius;
 orbit.radialSpeed=cos*dx+sin*ds;
 if(radius===RIM&&orbit.radialSpeed>0)orbit.radialSpeed*=-.32;
 orbit.momentum=radius*(cos*ds-sin*dx);
 // Marbles at the lip of the hole can be knocked back onto the bowl.
 if(radius<=DRAIN_RADIUS)orbit.readyAt??=time;
 else if(radius>DRAIN_RADIUS+.015)orbit.readyAt=undefined;
}

function collideInBowl(w){
 const bodies=[];
 for(const m of w.marbles){
  if(m.orbit&&!m.orbit.drain&&w.time-m.orbit.arrival>=INLET_TIME){
   bodies.push(bowlBody(m.orbit));
  }
 }
 if(bodies.length<2)return;
 const changed=new Set();
 const diameter=2*BALL;
 for(let pass=0;pass<3;pass++){
  for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
   const a=bodies[i],b=bodies[j],dx=b.x-a.x,ds=b.s-a.s;
   const distance=Math.hypot(dx,ds);
   if(distance>=diameter)continue;
   const nx=distance>1e-6?dx/distance:1,ns=distance>1e-6?ds/distance:0;
   const overlap=(diameter-distance)*.505;
   // Equal masses separate and exchange momentum along the contact normal.
   a.x-=nx*overlap;a.s-=ns*overlap;
   b.x+=nx*overlap;b.s+=ns*overlap;
   const speed=(b.vx-a.vx)*nx+(b.vs-a.vs)*ns;
   if(speed<0){
    const impulse=-.67*speed;
    a.vx-=impulse*nx;a.vs-=impulse*ns;
    b.vx+=impulse*nx;b.vs+=impulse*ns;
    if(-speed>.22)w.vortexImpacts++;
   }
   changed.add(a);changed.add(b);
  }
 }
 for(const body of changed)storeBowlBody(body,w.time);
}

function jumpPosition(m){
 const {jump,startX,apex}=m.flight;
 const t=clamp((m.s-jump.takeoff)/(jump.land-jump.takeoff),0,1);
 const launch=point(jump.takeoff,startX,BALL);
 const landing=point(jump.land,m.x,BALL);
 const position=launch.map((value,i)=>mix(value,landing[i],t));
 position[1]+=4*apex*t*(1-t);
 return position;
}
function advanceJump(w,m,dt){
 const oldS=m.s;
 m.s=Math.min(m.flight.jump.land,m.s+m.v*dt);
 m.x=clamp(m.x+m.vx*dt*.55,-HALF+BALL,HALF-BALL);
 m.roll+=(m.s-oldS)/BALL*.29;
 if(m.s<m.flight.jump.land)return;
 m.flight=null;
 m.jumpsLanded++;
 m.lastImpact=w.time;
 m.v*=.94;
}

function launchGateLift(w,side){
 if(w.launchAt===null)return 0;
 const delay=side===w.launchFirstSide?0:launchGate.stagger;
 const t=clamp((w.time-w.launchAt-delay)/launchGate.liftTime,0,1);
 return launchGate.lift*t*t*(3-2*t);
}
function launchGateBlocks(w,x){
 return (x<BALL&&launchGateLift(w,-1)<2*BALL)||(x>-BALL&&launchGateLift(w,1)<2*BALL);
}

function create(seed){
 function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
 const order=names.map((_,i)=>i);
 for(let i=6;i>0;i--){const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
 const marbles=order.map((id,lane)=>({
  id,x:(lane-3)*.86,s:1,v:0,vx:(random()-.5)*.75,
  drive:mix(2.65,3.12,random()),lastPin:-1,lastGate:-1,finished:false,
  roll:0,sideRoll:0,lastImpact:-Infinity,boostUntil:0,boostsUsed:0,orbit:null,inVortexDone:false,flight:null,jumpsLanded:0
 }));
 return {
  marbles,time:0,results:[],podiumAt:null,leaderChanges:0,leader:null,
  nextVortexExit:0,vortexExits:[],vortexImpacts:0,
  launchAt:null,launchFirstSide:random()<.5?-1:1
 };
}
function step(w,dt=STEP,coast=false){
 if(w.podiumAt!==null&&!coast)return;
 w.time+=dt;
 if(w.time>=w.nextVortexExit){
  let next=null,earliest=Infinity;
  for(const m of w.marbles){
   const orbit=m.orbit;
   if(!orbit||orbit.readyAt===undefined||orbit.drain)continue;
   const ready=orbit.readyAt;
   if(ready<earliest){next=orbit;earliest=ready;}
  }
  if(next&&w.time>=earliest){startDrain(next);w.nextVortexExit=w.time+.26;}
 }
 const crossed=[];
 const gateStop=launchGate.s-BALL;
 const gateQueue=[];
 for(const m of w.marbles){
  if(m.finished){
   const before=m.s;
   m.s=Math.min(END+RUNOUT-.7,m.s+m.v*dt);
   m.v*=Math.exp(-1.08*dt);
   m.roll+=(m.s-before)/BALL*.42;
   continue;
  }
  if(m.orbit){moveThroughVortex(w,m,dt);continue;}
  if(m.flight){advanceJump(w,m,dt);continue;}
  const prev=m.s,previousX=m.x;
  const slope=(trackY(m.s-.2)-trackY(m.s+.2))/.4;
  const boosted=w.time<m.boostUntil;
  m.v=clamp(m.v+(m.drive+slope*5.1-m.v*.31+(boosted?5.5:0))*dt,1.4,boosted?15.7:11);
  // Momentum carries the marble toward the outside of a turn as the track bends beneath it.
  m.vx+=(-4.4*Math.sin(bank(m.s))-.64*trackCurvature(m.s)*m.v**2-m.vx*.75)*dt;
  m.x+=m.vx*dt;
  m.s+=m.v*dt;
  if(prev>=gateStop-2*BALL&&prev<=gateStop){
   gateQueue.push(m);
   if(m.s>gateStop&&launchGateBlocks(w,m.x)){
    w.launchAt??=w.time+launchGate.hold;
    m.s=gateStop;
    m.v=0;
   }
  }
  const jump=jumps[m.jumpsLanded];
  if(jump&&m.s>=jump.takeoff){
   m.s=jump.takeoff;
   m.flight={jump,startX:m.x,apex:jump.arc*clamp(m.v/9.1,.73,1.23)};
   continue;
  }
  if(!m.inVortexDone&&m.s>=vortex.entry){
   m.x=clamp(m.x,-HALF+BALL,HALF-BALL);
   enterVortex(w,m);
   continue;
  }
  for(const [i,pad] of boosts.entries()){
   if(m.boostsUsed&(1<<i))continue;
   if(m.s<pad.start||m.s>pad.end||Math.abs(m.x-pad.x)>pad.half)continue;
   m.boostsUsed|=1<<i;
   m.boostUntil=w.time+.85;
   m.v=pad.launchSpeed??Math.min(15.7,m.v+3.5);
  }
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
 collideInBowl(w);
 for(let i=0;i<7;i++)for(let j=i+1;j<7;j++){
  const a=w.marbles[i],b=w.marbles[j];if(a.finished||b.finished||a.orbit||b.orbit||a.flight||b.flight)continue;
  const dx=b.x-a.x,dz=b.s-a.s,d=Math.hypot(dx,dz);
  if(d<.001||d>=BALL*2)continue;
  const nx=dx/d,nz=dz/d;
  const overlap=(BALL*2-d)/2;
  a.x-=nx*overlap;b.x+=nx*overlap;a.s-=nz*overlap;b.s+=nz*overlap;
  const rel=(b.vx-a.vx)*nx+(b.v-a.v)*nz;
  if(rel<0){const impulse=-.58*rel;a.vx-=nx*impulse;b.vx+=nx*impulse;a.v-=nz*impulse;b.v+=nz*impulse;}
 }
 for(const m of gateQueue){
  if(m.s>gateStop&&launchGateBlocks(w,m.x)){
   m.s=gateStop;
   m.v=0;
  }
 }
 for(const m of w.marbles){
  m.x=clamp(m.x,-HALF+BALL,HALF-BALL);
  const nextJump=jumps[m.jumpsLanded];
  if(!m.flight){
   if(nextJump)m.s=Math.min(m.s,nextJump.takeoff);
   if(m.jumpsLanded)m.s=Math.max(m.s,jumps[m.jumpsLanded-1].land);
  }
 }
 crossed.sort((a,b)=>a.at-b.at);for(const {m} of crossed)w.results.push(m);
 if(w.podiumAt===null&&w.results.length>=3)w.podiumAt=w.results[2].finishAt;
 const lead=w.results[0]||w.marbles.reduce((a,b)=>a.s>b.s?a:b);
 if(w.leader!==null&&w.leader!==lead.id)w.leaderChanges++;
 w.leader=lead.id;
}
const api={END,RUNOUT,HALF,BALL,STEP,names,colors,pins,gates,vortex,boosts,jumps,launchGate,launchGateLift,point,gateX,bumpHeight,chuteSurface,chuteHalfWidth,vortexPose,jumpPosition,create,step};
if(typeof module!=='undefined')module.exports=api;
else root.PrismRace=api;
})(typeof window==='undefined'?globalThis:window);
