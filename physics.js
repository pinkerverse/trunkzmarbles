/* TRUNKZ: fixed-step circle/segment physics, shared by app and regression tests. */
(function(root){
'use strict';
const W=540,H=960,R=21,LEFT=43,RIGHT=467,FINISH=4530,CATCH=FINISH+136,WALL=7,GRAVITY=500,MAX_FALL=480,MAX_BOUNCE=250,DT=1/240;
const names=['SUNNY','PINK','BLUE','LILAC','RED','ORANGE','MINT'];
// Each course pairs an upper section with a lower section.
const courses=[
 ['Switchback Springs',0,0],
 ['Pinball Parade',1,1],
 ['Rolling Rivals',2,2],
 ['Switchback Parade',0,1],
 ['Switchback Roll',0,2],
 ['Parade Springs',1,0],
 ['Pinball Switchbacks',1,2],
 ['Rolling Springs',2,0],
 ['Rolling Pinball',2,1],
 ['Double Seesaw',1,3]
];
const families=courses.map(([name])=>name);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function rng(seed){return ()=>{let t=seed+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
function create(seed,family){
 const random=rng(seed),range=(a,b)=>a+(b-a)*random();
 family=family??Math.floor(random()*courses.length);
 const [,upper,lower]=courses[family];
 const rails=[],rotors=[],bumpers=[];
 const line=(x1,y1,x2,y2,kind='ramp')=>rails.push({x1,y1,x2,y2,thickness:10,kind});
 const rotor=(x,y,l,s,type='spinner')=>rotors.push({x,y,l,s:s*range(.92,1.08),a:range(-Math.PI,Math.PI),phase:range(0,Math.PI*2),thickness:10,type});
 const funnel=(x,y,gap=114,drop=92)=>{line(LEFT,y,x-gap/2,y+drop,'funnel');line(RIGHT,y,x+gap/2,y+drop,'funnel');};
 const peg=(x,y,r=12,bank=false)=>bumpers.push({id:bumpers.length,x,y,r,bank,spring:true,flash:-10});
 // Staggered lanes leave 48 px between 12 px pegs: a 42 px marble fits,
 // but cannot free-fall through several aligned columns. The entry collects the field.
 const pins=(y,collect=true,rows=3,bank=true)=>{
  if(collect)funnel(248,y-140,100,62);
  for(let row=0;row<rows;row++){
   const xs=row%2?[147,219,291,363]:[111,183,255,327,399];
   xs.forEach(x=>peg(x,y+row*80,12,bank));
  }
 };
 const largePins=(y)=>{
  [145,255,365].forEach(x=>peg(x,y,22));
  [200,310].forEach(x=>peg(x,y+90,22));
 };
 // The full-width gate disappears on GO, releasing all seven from the same height.
 const gate={x1:LEFT,y1:336,x2:RIGHT,y2:336,thickness:8};
 const places=[93,147,201,255,309,363,417];
 const upperSection=()=>{
  if(upper===0){
   funnel(255,735,100,96);rotor(255,890,150,.85,'shutter');
   line(LEFT,1055,383,1152);pins(1400);
  }else if(upper===1){
   funnel(255,735,100,100);rotor(255,1000,200,1.3,'seesaw');
   pins(1400);
  }else{
   funnel(255,735,100,92);pins(1010,false);
   rotor(255,1320,200,1.15,'seesaw');
   line(LEFT,1485,205,1540);line(RIGHT,1485,305,1540);
  }
 };
 const lowerSection=()=>{
  if(lower===0){
   funnel(255,1700,100,96);rotor(255,1840,135,1.3,'pendulum');
   line(127,2190,RIGHT,2080);funnel(255,2350,100,92);
   largePins(2530);
   line(LEFT,2700,205,2752);line(RIGHT,2700,305,2752);
  }else if(lower===1){
   funnel(255,1690,100,90);
   line(255,1880,140,2000);line(255,1880,370,2000);
   line(LEFT,2140,205,2200);line(RIGHT,2140,305,2200);
   rotor(255,2340,180,-1.45);funnel(255,2520,100,90);
   largePins(2730);
  }else if(lower===2){
   funnel(280,1690,100,92);rotor(255,1910,132,1.4,'pendulum');
   line(LEFT,2135,383,2220);line(127,2445,RIGHT,2345);
   funnel(255,2590,100,90);largePins(2740);
  }else{
   funnel(255,1700,100,90);rotor(255,1930,180,1.45,'seesaw');
   line(LEFT,2110,378,2210);line(160,2380,RIGHT,2280);
   funnel(255,2480,100,85);largePins(2640);
  }
 };
 const crossWheel=()=>{
  rotor(255,195,354,-1.25,'cross');
  rotors.at(-1).thickness=14;
 };
 let vortex;
 const glassVortex=()=>{
  const direction=random()<.5?-1:1;
  vortex={x:255,y:0,direction,nextExit:0,collectUntil:0};
  funnel(255,0,172,65);
 };
 // Shuffle complete sections so their internal clearances stay intact.
 const sections=[
  {build:upperSection,origin:735,height:925},
  {build:lowerSection,origin:1690,height:1200},
  {build:crossWheel,origin:0,height:390},
  {build:glassVortex,origin:0,height:540}
 ];
 for(let i=sections.length-1;i>0;i--){
  const j=Math.floor(random()*(i+1));
  [sections[i],sections[j]]=[sections[j],sections[i]];
 }
 let sectionY=735;
 for(const {build,origin,height} of sections){
  const railStart=rails.length,rotorStart=rotors.length,pegStart=bumpers.length;
  build();
  const offset=sectionY-origin;
  if(build===glassVortex)vortex.y=sectionY;
  for(const rail of rails.slice(railStart)){rail.y1+=offset;rail.y2+=offset;}
  for(const obstacle of [...rotors.slice(rotorStart),...bumpers.slice(pegStart)])obstacle.y+=offset;
  sectionY+=height;
 }
 line(127,3900,RIGHT,3790);
 pins(4120,true,2);
 funnel(255,4370,100,78);
 // Open pockets between the staggered pins, with a collector below the bounce zone.
  for(const [row,positions] of [[0,[103,179,255,331,407]],[1,[141,217,293,369]]]){
  for(const x of positions){
   peg(x,480+85*row,10);
   bumpers[bumpers.length-1].openingRow=1<<row;
  }
 }
 if(vortex.y!==735)funnel(255,628,176,52);
 const catchRail={x1:LEFT,y1:CATCH,x2:RIGHT,y2:CATCH,thickness:12,kind:'catch'};rails.push(catchRail);
 for(let i=6;i>0;i--){const j=Math.floor(random()*(i+1));[places[i],places[j]]=[places[j],places[i]];}
 // A shared sideways drift varies the first contact without giving one slot a head start.
 const releaseDrift=(random()<.5?-1:1)*range(12,32);
 const marbles=places.map((x,id)=>({id,name:names[id],x,y:gate.y1-R-gate.thickness/2,vx:releaseDrift,vy:0,r:R,angle:0,omega:0,finished:false,finishedAt:null,contacts:0,pegHits:0,openingSprings:0,wallHits:0,lastSpring:-10,previousY:0}));
 return {seed,family,rails,rotors,bumpers,gate,catchRail,vortex,marbles,time:0,podiumTime:null,allFinishedAt:null,finishers:[],crossings:[],leadChanges:0,leader:null,done:false,contacts:0,pairContacts:0,springHits:0};
}
function contact(p,s,omega=0){
 const dx=s.x2-s.x1,dy=s.y2-s.y1,l2=dx*dx+dy*dy;if(l2<.001)return false;
 const t=clamp(((p.x-s.x1)*dx+(p.y-s.y1)*dy)/l2,0,1),qx=s.x1+t*dx,qy=s.y1+t*dy;
 const ax=p.x-qx,ay=p.y-qy,d=Math.hypot(ax,ay),depth=p.r+s.thickness/2-d;if(depth<=0||d<.0001)return false;
 const nx=ax/d,ny=ay/d;p.x+=nx*(depth+.001);p.y+=ny*(depth+.001);
 const svx=(s.vx||0)+(s.cx===undefined?0:-omega*(qy-s.cy)),svy=(s.vy||0)+(s.cx===undefined?0:omega*(qx-s.cx));
 const vn=(p.vx-svx)*nx+(p.vy-svy)*ny;
 if(vn<0){const restitution=s.kind==='catch'?.08:s.cx===undefined?.10:.28;p.vx-=(1+restitution)*vn*nx;p.vy-=(1+restitution)*vn*ny;
  const tx=-ny,ty=nx,vt=(p.vx-svx)*tx+(p.vy-svy)*ty,slip=vt-p.omega*p.r;
  const impulse=clamp(slip/3,-Math.abs(vn)*.22,Math.abs(vn)*.22);p.vx-=impulse*tx;p.vy-=impulse*ty;p.omega+=2*impulse/p.r;
 }
 if(s.kind==='catch'){p.vx*=.985;p.omega*=.985;}p.contacts++;return true;
}
function pair(a,b){
 const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),depth=a.r+b.r-d;if(depth<=0||d<.0001)return false;
 const nx=dx/d,ny=dy/d;a.x-=nx*(depth+.002)/2;a.y-=ny*(depth+.002)/2;b.x+=nx*(depth+.002)/2;b.y+=ny*(depth+.002)/2;
 const vn=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;if(vn<0){const j=-vn*.64;a.vx-=j*nx;a.vy-=j*ny;b.vx+=j*nx;b.vy+=j*ny;}return true;
}
function movingSegments(world){
 return world.rotors.flatMap(s=>{
  if(s.type==='shutter'){const x=s.x+125*Math.sin(world.time*s.s+s.phase);return {x1:x-s.l/2,y1:s.y,x2:x+s.l/2,y2:s.y,thickness:s.thickness,cx:x,cy:s.y,omega:0,vx:125*s.s*Math.cos(world.time*s.s+s.phase),type:s.type};}
  let a=s.a,omega=s.s;
  if(s.type==='seesaw'){a=.47*Math.sin(world.time*s.s+s.phase);omega=.47*s.s*Math.cos(world.time*s.s+s.phase);}
  else if(s.type==='pendulum'){a=Math.PI/2+.73*Math.sin(world.time*s.s+s.phase);omega=.73*s.s*Math.cos(world.time*s.s+s.phase);}
  else a=s.a+s.s*world.time;
  const segment=angle=>{
   const c=Math.cos(angle),v=Math.sin(angle),half=s.type==='pendulum'?0:s.l/2;
   return {x1:s.x-c*half,y1:s.y-v*half,x2:s.x+c*(s.type==='pendulum'?s.l:s.l/2),y2:s.y+v*(s.type==='pendulum'?s.l:s.l/2),thickness:s.thickness,cx:s.x,cy:s.y,omega,type:s.type};
  };
  return s.type==='cross'?[segment(a),segment(a+Math.PI/2)]:segment(a);
 });
}
// The bowl is a change of plane: flight pauses while each marble spirals inward.
function enterVortex(p,vortex,time){
 const offset=p.x-vortex.x;
 if(time>=vortex.collectUntil)vortex.collectUntil=time+1.4;
 const phase=clamp(offset/140,-.9,.9);
 const radialBias=Math.abs(offset)/135;
 const spinBias=clamp(p.vx*vortex.direction/300,-.8,.8);
 // Inside entries with a favorable tangent can reach the drain ahead of earlier arrivals.
 const lap=clamp(1.55+1.6*radialBias+1.45*spinBias,1,3.45);
 p.orbit={
  arrived:time,x:p.x,phase,
  startsInward:vortex.collectUntil+.60,
  lap,exitSide:Math.sign(offset+p.vx*.12)||vortex.direction
 };
}

function vortexPose(p,vortex,time){
 const orbit=p.orbit;
 const elapsed=time-orbit.arrived;
 const entry=clamp(elapsed/.24,0,1);
 const progress=clamp((time-orbit.startsInward)/orbit.lap,0,1);
 const angle=-Math.PI/2+orbit.phase+vortex.direction*(elapsed*2.05+1.25*progress);
 // Hold a visible outer lap. Only the last part of a lap converges at the drain.
 const radius=(1-.12*Math.sin(Math.min(elapsed,1.1)*Math.PI/2))*(1-progress**2.6);
 const x=vortex.x+165*radius*Math.cos(angle);
 const y=vortex.y+273+130*radius*Math.sin(angle);
 const drop=orbit.dropAt===undefined?0:clamp((time-orbit.dropAt)/.28,0,1);
 return {
  x:orbit.x+(x-orbit.x)*entry+orbit.exitSide*15*drop**2,
  y:vortex.y+114+(y-vortex.y-114)*entry+185*drop**2,
  scale:1-.42*progress+.42*drop,
  roll:vortex.direction*elapsed*2.5
 };
}

function exitVortex(p,vortex){
 const side=p.orbit.exitSide;
 p.orbit=null;
 p.vortexPassed=true;
 p.x=vortex.x+side*15;
 p.y=vortex.y+458;
 p.vx=side*125;
 p.vy=285;
 p.previousY=p.y;
}

function step(world,dt=DT,continueFinish=false){
 if(world.done&&!continueFinish)return;
 const start=world.time;world.time+=dt;const segments=[...world.rails,...movingSegments(world)];
 // Space releases so two marbles cannot spawn inside one another at the outlet.
 const bowl=world.vortex;
 if(bowl&&world.time>=bowl.nextExit){
  let next=null,readyAt=Infinity;
  for(const p of world.marbles){
   if(!p.orbit||p.orbit.dropAt!==undefined)continue;
   const ready=p.orbit.startsInward+p.orbit.lap;
   if(ready<readyAt){next=p;readyAt=ready;}
  }
  if(next&&world.time>=readyAt){
   next.orbit.dropAt=world.time;
   bowl.nextExit=world.time+.16;
  }
 }
 // Orbiting marbles are on the bowl surface, outside the side-view collision plane.
 for(const p of world.marbles){
  p.previousY=p.y;
  if(p.orbit){
   if(p.orbit.dropAt!==undefined&&world.time-p.orbit.dropAt>=.28)exitVortex(p,world.vortex);
   continue;
  }
  p.vy+=GRAVITY*dt;p.vx*=Math.exp(-.035*dt);
  p.vx=clamp(p.vx,-750,750);p.vy=clamp(p.vy,-480,MAX_FALL);
  p.x+=p.vx*dt;p.y+=p.vy*dt;p.angle+=p.omega*dt;
  const inlet=(world.vortex?.y??Infinity)+114;
  if(!p.vortexPassed&&p.previousY<inlet&&p.y>=inlet)enterVortex(p,world.vortex,world.time);
 }
 for(let iteration=0;iteration<3;iteration++){
  for(const p of world.marbles){
   if(p.orbit)continue;
   for(const s of segments)if(p.y>Math.min(s.y1,s.y2)-p.r-8&&p.y<Math.max(s.y1,s.y2)+p.r+8){if(contact(p,s,s.omega||0))world.contacts++;}
   for(const b of world.bumpers){const dx=p.x-b.x,dy=p.y-b.y,d=Math.hypot(dx,dy),depth=p.r+b.r-d;
    if(depth>0&&d>.001){const nx=dx/d,ny=dy/d;p.x+=nx*(depth+.001);p.y+=ny*(depth+.001);const vn=p.vx*nx+p.vy*ny;
     if(vn<0){let out=-vn*.35;if(b.spring&&vn<-35&&world.time-p.lastSpring>.16&&!(p.openingSprings&b.openingRow)){p.openingSprings|=b.openingRow||0;out=clamp(-vn*.92,130,MAX_BOUNCE);p.lastSpring=world.time;b.flash=world.time;world.springHits++;}p.vx+=(out-vn)*nx;p.vy+=(out-vn)*ny;}p.contacts++;if(b.bank)p.pegHits++;}
   }
   if(p.x<LEFT+p.r+WALL/2){p.x=LEFT+p.r+WALL/2;if(p.vx<0){p.vx*=-.12;p.wallHits++;}}
   if(p.x>RIGHT-p.r-WALL/2){p.x=RIGHT-p.r-WALL/2;if(p.vx>0){p.vx*=-.12;p.wallHits++;}}
  }
  for(let i=0;i<7;i++)for(let j=i+1;j<7;j++)if(!world.marbles[i].orbit&&!world.marbles[j].orbit&&pair(world.marbles[i],world.marbles[j]))world.pairContacts++;
 }
 for(const p of world.marbles){p.x=clamp(p.x,LEFT+p.r+WALL/2,RIGHT-p.r-WALL/2);p.vy=Math.min(p.vy,MAX_FALL);}
 const crossed=[];
 for(const p of world.marbles)if(!p.finished&&p.previousY<FINISH&&p.y>=FINISH){p.finished=true;p.finishedAt=start+dt*(FINISH-p.previousY)/(p.y-p.previousY);crossed.push(p);world.crossings.push({id:p.id,from:p.previousY,to:p.y,x:p.x,time:p.finishedAt});}
 crossed.sort((a,b)=>a.finishedAt-b.finishedAt);world.finishers.push(...crossed);
 const lead=world.finishers[0]||world.marbles.reduce((a,b)=>a.y>b.y?a:b);if(world.leader!==null&&world.leader!==lead.id)world.leadChanges++;world.leader=lead.id;
 if(world.finishers.length>=3&&!world.done){world.done=true;world.podiumTime=world.finishers[2].finishedAt;}
 if(world.finishers.length===7&&world.allFinishedAt===null)world.allFinishedAt=world.time;
}
const api={W,H,R,LEFT,RIGHT,FINISH,CATCH,WALL,GRAVITY,MAX_FALL,MAX_BOUNCE,DT,names,families,clamp,rng,create,step,movingSegments,vortexPose};
if(typeof module!=='undefined')module.exports=api;else root.TRUNKZPhysics=api;
})(typeof window==='undefined'?globalThis:window);
