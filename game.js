'use strict';
(()=>{
const P=window.TRUNKZPhysics,{W,H,LEFT,RIGHT,FINISH,CATCH,WALL,clamp}=P;
const COURSE_OFFSET=(W-LEFT-RIGHT)/2;
const $=id=>document.getElementById(id),canvas=$('scene'),ctx=canvas.getContext('2d',{alpha:false});
const keys=['sunny','pink','blue','lilac','red','orange','mint'];
const sprites=keys.map(key=>{const im=new Image();im.src=`./assets/marble-${key}.svg`;return im;});
let world,mode='loading',chosen=-1,camera=0,cameraTarget=0,goTime=0,countdown=0,lastBeat=0;
let vortexCameraUntil=null;
let lastFrame=0,accumulator=0,audio=null,previousFamily=-1,raceNumber=0;
const courseQueue=[];
const status=s=>$('status').textContent=s;
function setMode(next){mode=next;document.body.dataset.mode=next;$('start').disabled=!['ready','results'].includes(next);}
function newRace(){
const seed=crypto.getRandomValues(new Uint32Array(1))[0];
if(!courseQueue.length){
 const random=P.rng(seed);
 courseQueue.push(...P.families.keys());
 for(let i=courseQueue.length-1;i>0;i--){
  const j=Math.floor(random()*(i+1));
  [courseQueue[i],courseQueue[j]]=[courseQueue[j],courseQueue[i]];
 }
 const last=courseQueue.length-1;
 if(courseQueue[last]===previousFamily){
  const j=Math.floor(random()*last);
  [courseQueue[last],courseQueue[j]]=[courseQueue[j],courseQueue[last]];
 }
}
const family=courseQueue.pop();previousFamily=family;
world=P.create(seed,family);camera=0;cameraTarget=0;vortexCameraUntil=null;goTime=0;countdown=0;lastBeat=0;accumulator=0;raceNumber++;
chosen=-1;$('start').textContent='START RACE';setMode('ready');status('Pick a marble. Which one will win?');
$('picks').replaceChildren(...world.marbles.map(p=>{const b=document.createElement('button');b.style.left=`${(p.x+COURSE_OFFSET-27)/W*100}%`;b.style.top=`${(p.y-28)/H*100}%`;b.setAttribute('aria-label',`Pick ${p.name}`);b.setAttribute('aria-pressed','false');b.addEventListener('click',()=>select(p.id));return b;}));
}
function select(id){if(mode!=='ready')return;chosen=id;[...$('picks').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===id)));status(`${P.names[id]} selected. Press Start Race.`);}
function unlockAudio(){try{audio=audio||new(window.AudioContext||window.webkitAudioContext)();audio.resume().catch(()=>{});}catch(_){}}
function tone(f,d=.12,offset=0,volume=.055){if(!audio)return;try{const t=audio.currentTime+offset,o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.setValueAtTime(f,t);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(volume,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+d+.01);}catch(_){}}
function start(){
if(mode==='results'){newRace();return;}if(mode!=='ready')return;
unlockAudio();countdown=3;lastBeat=3;setMode('countdown');tone(360,.12);status('3 — get ready!');
}
function results(){setMode('results');$('start').textContent='RACE AGAIN';[523,659,784,1047].forEach((f,i)=>tone(f,.18,i*.1));status(`${world.finishers.slice(0,3).map((p,i)=>`${i+1}: ${p.name}`).join('. ')}. Race time ${(world.podiumTime||world.time).toFixed(1)} seconds. Race Again returns to a new starting platform.`);}
function update(dt){
 if(mode==='countdown'){
  countdown=Math.max(0,countdown-dt);const beat=Math.ceil(countdown);
  if(beat>0&&beat!==lastBeat){lastBeat=beat;tone(360+(3-beat)*100,.12);status(`${beat} — get ready!`);}
  if(countdown===0){goTime=0;setMode('racing');tone(720,.18);tone(960,.2,.10);status('GO! The marbles are racing.');}
  return;
 }
 if(mode!=='racing')return;
 goTime+=dt;P.step(world,dt);
 const leader=world.finishers.length?FINISH:Math.max(...world.marbles.map(p=>p.y));
 const bowlY=world.vortex.y;
 const frameBowl=leader>=bowlY-65&&(vortexCameraUntil===null||world.time<vortexCameraUntil);
 if(frameBowl&&vortexCameraUntil===null&&world.marbles.some(p=>p.vortexPassed)){
  vortexCameraUntil=world.time+1.05;
 }
 // Let the bowl settle in the frame, hold it through the first drops, then ease back to the race.
 const followTarget=clamp(leader-380,0,FINISH-500);
 const target=frameBowl?bowlY-195:followTarget;
 const sensitivity=frameBowl?4:Math.abs(target-camera)>130?3.2:7.5;
 cameraTarget=Math.max(cameraTarget,target);
 camera+=(cameraTarget-camera)*(1-Math.exp(-dt*sensitivity));
 // End at the third real crossing. No wait for stragglers or collection animation.
 if(world.done)results();
}
const INK='#f7f9ff', SILVER='#bac2cf';
const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let backdrop, pegPaint;

function line(x1,y1,x2,y2,width,color){
 ctx.strokeStyle=color;
 ctx.lineWidth=width;
 ctx.lineCap='round';
 ctx.beginPath();
 ctx.moveTo(x1,y1);
 ctx.lineTo(x2,y2);
 ctx.stroke();
}

function glassRail(x1,y1,x2,y2,width=10){
 if(Math.max(y1,y2)<camera-24||Math.min(y1,y2)>camera+H+24)return;
 const dx=x2-x1,dy=y2-y1,length=Math.hypot(dx,dy);
 if(!length)return;
 const nx=-dy/length,ny=dx/length,half=width/2;
 const glass=ctx.createLinearGradient(x1-nx*half,y1-ny*half,x1+nx*half,y1+ny*half);
 glass.addColorStop(0,'rgba(251,253,255,.95)');
 glass.addColorStop(.24,'rgba(223,232,243,.78)');
 glass.addColorStop(.54,'rgba(174,193,216,.42)');
 glass.addColorStop(.78,'rgba(99,121,149,.40)');
 glass.addColorStop(1,'rgba(220,231,248,.77)');
 ctx.save();
 line(x1,y1+4,x2,y2+4,width+3,'#040509');
 line(x1,y1,x2,y2,width,glass);
 ctx.restore();
}

function box(x,y,w,h,r,fill,stroke){
 ctx.beginPath();
 ctx.roundRect(x,y,w,h,r);
 ctx.fillStyle=fill;
 ctx.fill();
 if(stroke){ctx.lineWidth=1;ctx.strokeStyle=stroke;ctx.stroke();}
}

function text(value,x,y,size=20,color=INK,weight=900){
 ctx.font=`${weight} ${size}px ui-rounded,'Arial Rounded MT Bold','Trebuchet MS',system-ui,sans-serif`;
 ctx.fillStyle=color;
 ctx.textAlign='center';
 ctx.textBaseline='middle';
 ctx.fillText(value,x,y);
}

function spherePaint(radius){
 const glass=ctx.createRadialGradient(-radius*.32,-radius*.46,0,0,0,radius);
 glass.addColorStop(0,'rgba(255,255,255,.30)');
 glass.addColorStop(.48,'rgba(255,255,255,0)');
 glass.addColorStop(.78,'rgba(4,8,16,.12)');
 glass.addColorStop(1,'rgba(4,8,16,.50)');
 return glass;
}

function marble(id,x,y,r,angle=0,selected=false){
 ctx.save();
 ctx.translate(x,y);
 const shadow=ctx.createRadialGradient(3,5,r*.74,3,5,r+10);
 shadow.addColorStop(0,'rgba(0,0,0,.8)');
 shadow.addColorStop(1,'rgba(0,0,0,0)');
 ctx.fillStyle=shadow;
 ctx.fillRect(-r-12,-r-12,2*r+24,2*r+28);
 ctx.save();
 ctx.rotate(angle);
 ctx.drawImage(sprites[id],10,10,236,236,-r,-r,r*2,r*2);
 ctx.restore();

 // Lighting stays in place while the original character artwork rolls.
 ctx.beginPath();
 ctx.arc(0,0,r-.6,0,Math.PI*2);
 ctx.fillStyle=spherePaint(r);
 ctx.fill();
 ctx.strokeStyle='rgba(255,255,255,.68)';
 ctx.lineWidth=1.2;
 ctx.stroke();
 if(selected){
  ctx.beginPath();
  ctx.arc(0,0,r+5,0,Math.PI*2);
  ctx.strokeStyle=INK;
  ctx.lineWidth=1.8;
  ctx.stroke();
 }
 ctx.restore();
}

function clearScene(){
 if(!backdrop){
  backdrop=ctx.createRadialGradient(220,260,32,255,420,615);
  backdrop.addColorStop(0,'#222935');
  backdrop.addColorStop(.5,'#10141c');
  backdrop.addColorStop(1,'#08090d');
 }
 ctx.fillStyle=backdrop;
 ctx.fillRect(-COURSE_OFFSET,0,W,H);
}

function walls(){
 // Keep the outside silhouette perfectly straight, even at ramp joints.
 for(const x of [LEFT,RIGHT]){
  ctx.fillStyle='#090b10';
  ctx.fillRect(x-WALL/2,0,WALL,H);
  ctx.fillStyle='#424b58';
  ctx.fillRect(x-1.5,0,3,H);
  ctx.fillStyle='#9ca8b7';
  ctx.fillRect(x-.5,0,1,H);
 }
}

function pin(x,y,r,impact=0){
 if(y<camera-r-18||y>camera+H+r+18)return;
 ctx.save();
 ctx.translate(x,y);
 ctx.scale(r,r);
 if(!pegPaint){
  pegPaint=ctx.createRadialGradient(-.36,-.45,.04,0,0,1);
  pegPaint.addColorStop(0,'#fafcff');
  pegPaint.addColorStop(.3,'#d5deeb');
  pegPaint.addColorStop(.74,'#8797ad');
  pegPaint.addColorStop(1,'#4b586b');
 }
 ctx.beginPath();
 ctx.arc(.13,.24,1.07,0,Math.PI*2);
 ctx.fillStyle='#08090e';
 ctx.fill();
 ctx.beginPath();
 ctx.arc(0,0,1,0,Math.PI*2);
 ctx.fillStyle=pegPaint;
 ctx.fill();
 ctx.strokeStyle='rgba(248,251,255,.65)';
 ctx.lineWidth=.08;
 ctx.stroke();
 if(impact>0&&!reducedMotion){
  ctx.beginPath();
  ctx.arc(0,0,1.15+(1-impact)*.6,0,Math.PI*2);
  ctx.strokeStyle=`rgba(255,255,255,${impact*.65})`;
  ctx.lineWidth=.12;
  ctx.stroke();
 }
 ctx.restore();
}

function paintVortex(bowl){
 const x=bowl.x,y=bowl.y+273;
 if(y+190<camera||y-150>camera+H)return;

 // A foreshortened rim makes the bowl read as a surface viewed from above.
 ctx.save();
 ctx.translate(x,y);
 const chute=ctx.createLinearGradient(-39,0,39,0);
 chute.addColorStop(0,'#637287');
 chute.addColorStop(.28,'#182433');
 chute.addColorStop(.68,'#0b1019');
 chute.addColorStop(1,'#536377');
 box(-39,0,78,188,28,chute,'#788ba4');
 const glass=ctx.createRadialGradient(-25,-24,10,0,0,192);
 glass.addColorStop(0,'#080d17');
 glass.addColorStop(.45,'#141e2b');
 glass.addColorStop(.88,'#344356');
 glass.addColorStop(1,'#8f9fb1');
 ctx.beginPath();
 ctx.ellipse(0,0,188,141,0,0,Math.PI*2);
 ctx.fillStyle=glass;
 ctx.fill();
 ctx.lineWidth=3;
 ctx.strokeStyle='#c9d6e4';
 ctx.stroke();
 ctx.beginPath();
 ctx.ellipse(0,0,176,132,0,0,Math.PI*2);
 ctx.lineWidth=1;
 ctx.strokeStyle='#8899b280';
 ctx.stroke();

 const phase=reducedMotion?0:world.time*bowl.direction*.48;
 for(let arm=0;arm<3;arm++){
  ctx.beginPath();
  for(let i=0;i<=40;i++){
   const t=i/40, radius=1-.78*t;
   const angle=phase+arm*2*Math.PI/3+bowl.direction*3.75*t;
   const px=161*radius*Math.cos(angle),py=117*radius*Math.sin(angle);
   if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
  }
  ctx.strokeStyle='#bdcfe94d';
  ctx.lineWidth=2;
  ctx.stroke();
 }
 ctx.beginPath();
 ctx.ellipse(0,0,24,18,0,0,Math.PI*2);
 ctx.fillStyle='#060910';
 ctx.fill();
 ctx.strokeStyle='#b9cbe388';
 ctx.lineWidth=2;
 ctx.stroke();
 ctx.restore();
}

function course(){
 ctx.save();
 ctx.beginPath();
 ctx.rect(LEFT,0,RIGHT-LEFT,H);
 ctx.clip();
 ctx.translate(0,-camera);
 paintVortex(world.vortex);
 for(const rail of world.rails)glassRail(rail.x1,rail.y1,rail.x2,rail.y2,rail.thickness);
 if(mode==='ready'||mode==='countdown'){
  const gate=world.gate;
  glassRail(gate.x1,gate.y1,gate.x2,gate.y2,gate.thickness);
 }
 for(const rotor of P.movingSegments(world)){
  glassRail(rotor.x1,rotor.y1,rotor.x2,rotor.y2,rotor.thickness);
  if(rotor.type!=='cross')pin(rotor.cx,rotor.cy,5);
 }
 for(const wheel of world.rotors){
  if(wheel.type==='cross')pin(wheel.x,wheel.y,13);
 }
 for(const bumper of world.bumpers){
  pin(bumper.x,bumper.y,bumper.r,clamp(1-(world.time-bumper.flash)/.23,0,1));
 }
 if(FINISH-camera<H+40){
  const tile=(RIGHT-LEFT)/24;
  for(let i=0;i<24;i++)for(let j=0;j<2;j++){
   ctx.fillStyle=(i+j)%2?'#f4f6fa':'#303846';
   ctx.fillRect(LEFT+i*tile,FINISH+j*tile,tile+.2,tile+.2);
  }
  text('FINISH',255,FINISH-40,21);
  glassRail(LEFT,CATCH-30,LEFT,CATCH);
  glassRail(RIGHT,CATCH-30,RIGHT,CATCH);
 }
 for(const p of world.marbles){
  if(p.orbit){
   const pose=P.vortexPose(p,world.vortex,world.time);
   if(pose.y-camera>=-40&&pose.y-camera<=H+40)marble(p.id,pose.x,pose.y,p.r*pose.scale,p.angle+pose.roll,chosen===p.id);
  }else if(p.y-camera>=-p.r-16&&p.y-camera<=H+p.r+16){
   marble(p.id,p.x,p.y,p.r,p.angle,chosen===p.id);
  }
 }
 ctx.restore();
 walls();
}

function ready(){
 text('PICK A MARBLE',255,130,35);
 text('Which one will win?',255,169,20,SILVER,600);
 if(mode==='ready')for(const p of world.marbles)text(p.name,p.x,p.y-39,11,SILVER,800);
}
function countdownArt(){
 const digit=Math.max(1,Math.ceil(countdown)),elapsed=digit-countdown;
 const scale=1+.08*Math.exp(-elapsed*8);
 ctx.save();ctx.translate(255,228);ctx.scale(scale,scale);text(String(digit),0,0,78);ctx.restore();
}
function goArt(){
 const scale=1+.08*Math.exp(-goTime*8);
 ctx.save();ctx.translate(255,228);ctx.scale(scale,scale);text('GO!',0,0,78);ctx.restore();
}
function podium(){
walls();text('WINNER!',255,163,53);const winners=world.finishers.slice(0,3),winner=winners[0];
marble(winner.id,255,297,83);text(`${winner.name} WINS!`,255,416,37);text(chosen<0?'Did you pick the winner?':chosen===winner.id?'YOU PICKED THE WINNER!':winners.some(p=>p.id===chosen)?'YOUR PICK MADE THE PODIUM!':'A REMATCH?',255,462,16,SILVER,700);
const cols=[{p:winners[1],x:95,y:628,rank:2},{p:winner,x:207,y:581,rank:1},{p:winners[2],x:319,y:654,rank:3}];
for(const c of cols){
 const x=c.x+48,glass=ctx.createLinearGradient(c.x,c.y,c.x+96,721);
 glass.addColorStop(0,c.rank===1?'#667483':'#434d5c');
 glass.addColorStop(1,'#131821');
 box(c.x,c.y,96,721-c.y,14,glass,'#98a6b8');
 marble(c.p.id,x,c.y-45,c.rank===1?37:32);
 text(String(c.rank),x,c.y+(c.rank===3?22:30),26);
 text(c.p.name,x,699,14);
}
}
function resize(){const rect=canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,3);const w=Math.round(rect.width*d),h=Math.round(rect.height*d);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;backdrop=null;pegPaint=null;}}
function draw(){resize();ctx.setTransform(canvas.width/W,0,0,canvas.height/H,COURSE_OFFSET*canvas.width/W,0);clearScene();if(!world){text('LOADING MARBLES',255,440,25);return;}if(mode==='results')podium();else{course();if(mode==='ready'||mode==='countdown')ready();if(mode==='countdown')countdownArt();if(mode==='racing'&&goTime<.65)goArt();}}
function frame(now){const delta=lastFrame?Math.min((now-lastFrame)/1000,.05):0;lastFrame=now;accumulator+=delta;while(accumulator>=P.DT){update(P.DT);accumulator-=P.DT;}draw();if(new URLSearchParams(location.search).has('qa'))canvas.dataset.race=JSON.stringify(window.TRUNKZ_DEBUG.state());requestAnimationFrame(frame);}
$('start').addEventListener('click',start);document.addEventListener('visibilitychange',()=>{lastFrame=0;accumulator=0;});
window.TRUNKZ_DEBUG={state:()=>({version:24,mode,seed:world?.seed,family:world?.family,raceNumber,chosen,time:world?.time,podiumTime:world?.podiumTime,allFinishedAt:world?.allFinishedAt,springHits:world?.springHits,gatePresent:mode==='ready'||mode==='countdown',countdown,numberBottom:228+78*1.08/2,marbleTop:world?Math.min(...world.marbles.map(p=>p.y-p.r)):null,catchY:CATCH,camera,vortexY:world?.vortex.y,orbiting:world?.marbles.filter(p=>p.orbit).length,leadChanges:world?.leadChanges,contacts:world?.contacts,pairContacts:world?.pairContacts,results:world?.finishers.map(p=>p.name),crossings:world?.crossings,positions:world?.marbles.map(p=>({name:p.name,x:p.x,y:p.y,angle:p.angle,contacts:p.contacts,pegHits:p.pegHits,finished:p.finished}))})};
draw();Promise.all(sprites.map(im=>im.decode())).then(()=>{newRace();requestAnimationFrame(frame);}).catch(()=>{status('Could not load the marble artwork. Please reopen the app online.');$('start').disabled=true;$('start').textContent='REOPEN TO LOAD';});
})();
