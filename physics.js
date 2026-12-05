// Pure collision and locomotion math. All distances are in meters.
export const add=(a,b)=>a.map((v,i)=>v+b[i]);
export const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export const mul=(a,s)=>a.map(v=>v*s);
export const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export const len=a=>Math.hypot(...a);
export const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
export const limit=(a,max)=>len(a)>max?mul(a,max/len(a)):a.slice();
export const ZERO=()=>[0,0,0];
export const HAND_RADIUS=.09;
export const box=(center,size,material,angle=0)=>({center,half:mul(size,.5),material,angle,c:Math.cos(angle),s:Math.sin(angle)});
function rotate(v,c,s){return [v[0]*c-v[1]*s,v[0]*s+v[1]*c,v[2]];}
// Exact sphere-vs-oriented-box contact, including sphere centers inside a box.
export function contact(p,r,b){
 const q=rotate(sub(p,b.center),b.c,-b.s), h=b.half;
 const nearest=q.map((x,i)=>clamp(x,-h[i],h[i]));
 const d=sub(q,nearest), distance=len(d);
 if(distance>=r) return null;
 let normal,depth;
 if(distance>1e-8){normal=mul(d,1/distance);depth=r-distance;}
 else {let axis=0;for(let i=1;i<3;i++)if(h[i]-Math.abs(q[i])<h[axis]-Math.abs(q[axis]))axis=i;
 normal=ZERO();normal[axis]=q[axis]>=0?1:-1;depth=r+h[axis]-Math.abs(q[axis]);}
 return {normal:rotate(normal,b.c,b.s),depth,material:b.material,box:b};
}
export function resolveSphere(p,r,boxes){
 p=p.slice();let hit=null;
 for(let pass=0;pass<5;pass++){
  let deepest=null;for(const b of boxes){const c=contact(p,r,b);if(c&&(!deepest||c.depth>deepest.depth))deepest=c;}
  if(!deepest)break;hit=deepest;p=add(p,mul(deepest.normal,deepest.depth+.0002));
 }
 return {position:p,hit};
}
// Subdivide fast motion so hands cannot pass through thin obstacles.
export function sweepSphere(start,end,r,boxes){
 const delta=sub(end,start),steps=Math.min(160,Math.max(1,Math.ceil(len(delta)/(.45*r))));
 let previous=start.slice();
 for(let i=1;i<=steps;i++){
  const p=add(start,mul(delta,i/steps));let deepest=null;
  for(const b of boxes){const c=contact(p,r,b);if(c&&(!deepest||c.depth>deepest.depth))deepest=c;}
  if(deepest){
   let lo=previous,hi=p;for(let k=0;k<9;k++){const m=mul(add(lo,hi),.5);if(boxes.some(b=>contact(m,r,b)))hi=m;else lo=m;}
   const result=resolveSphere(hi,r,boxes);
   return {position:result.position,hit:result.hit||deepest};
  }
  previous=p;
 }
 return {position:end.slice(),hit:null};
}
// The body uses a lower, middle and head sphere. The lower sphere remains at floor
// level for the selected standing height; crouching compresses the body stack.
export function bodyParts(head,standingHeight){
 const lower=Math.min(head[1]-.24,head[1]-standingHeight+.28);
 const middle=(lower+head[1]-.15)*.5;
 return [{p:[head[0],lower,head[2]],r:.27},{p:[head[0],middle,head[2]],r:.25},{p:head.slice(),r:.16}];
}
export function moveBody(head,delta,height,boxes,startHeight=height){
 const steps=Math.min(100,Math.max(1,Math.ceil(len(delta)/.075)));
 let moved=ZERO(),normals=[];const partDelta=mul(delta,1/steps);
 for(let step=0;step<steps;step++){
  let offset=add(moved,partDelta);
  for(let pass=0;pass<5;pass++){
   let deepest=null;
   for(const part of bodyParts(add(head,offset),startHeight+(height-startHeight)*(step+1)/steps))for(const b of boxes){const c=contact(part.p,part.r,b);if(c&&(!deepest||c.depth>deepest.depth))deepest=c;}
   if(!deepest)break;
   offset=add(offset,mul(deepest.normal,deepest.depth+.0003));normals.push(deepest.normal);
  }
  moved=offset;
 }
 return {delta:moved,normals};
}
export function clipVelocity(v,normals){let out=v.slice();for(const n of normals){const inward=dot(out,n);if(inward<0)out=sub(out,mul(n,inward));}return out;}
// WebXR adaptation of Another Axiom's published GorillaLocomotion (MIT).
// Unity's sphere casts and rigidbody are replaced by the arena's OBB sweeps.
// See LICENSE-GorillaLocomotion.txt. Tuning values below are GORA's, not
// claimed to be the settings in the current commercial Gorilla Tag build.
export const LOCO={armLength:1.5,unstick:1,gravity:9.81,slide:.03,singleSlide:.001,historySeconds:.10,jumpThreshold:.75,jumpMultiplier:1.12,maxJumpSpeed:5.5};
export function handState(){return {position:null,touching:false,material:null,lastSound:-Infinity};}
const unit=v=>len(v)>1e-9?mul(v,1/len(v)):ZERO();
export function trackedHand(head,hand){return add(head,limit(sub(hand,head),LOCO.armLength));}
// First sweep, tangent-plane slip, then a second sweep toward the target.
// A clean miss allows immediate release rather than retaining an arbitrary anchor.
export function iterativeCast(start,end,r,boxes,single=true){
 const first=sweepSphere(start,end,r,boxes);
 if(!first.hit)return first;
 const residual=sub(end,first.position),n=first.hit.normal;
 const tangent=mul(sub(residual,mul(n,dot(residual,n))),single?LOCO.singleSlide:LOCO.slide);
 if(len(tangent)<1e-7)return first;
 const along=sweepSphere(first.position,add(first.position,tangent),r,boxes);
 if(along.hit)return along;
 const second=sweepSphere(along.position,end,r,boxes);
 return second.hit?second:first;
}
export function initialHandPass(state,raw,boxes,dt){
 if(!state.position){state.position=resolveSphere(raw,HAND_RADIUS,boxes).position;return {hit:null,push:ZERO(),touching:false};}
 const probe=add(raw,[0,-2*LOCO.gravity*dt*dt,0]);
 const cast=iterativeCast(state.position,probe,HAND_RADIUS,boxes,true);
 if(!cast.hit)return {hit:null,push:ZERO(),touching:false};
 const fixed=state.touching?state.position:cast.position;
 return {hit:cast.hit,push:sub(fixed,raw),touching:true};
}
export function finalHandPass(state,head,raw,boxes,single,initial){
 if(!state.position)state.position=resolveSphere(raw,HAND_RADIUS,boxes).position;
 const cast=iterativeCast(state.position,raw,HAND_RADIUS,boxes,single);
 let pos=cast.hit?cast.position:raw.slice(),hit=cast.hit||initial.hit;
 let touching=!!hit;
 // Only release a stuck hand if a clear path exists from head to controller.
 if(touching&&len(sub(raw,pos))>LOCO.unstick){
  const toward=sub(raw,head),end=add(head,mul(unit(toward),Math.max(0,len(toward)-HAND_RADIUS)));
  if(!sweepSphere(head,end,HAND_RADIUS*.995,boxes).hit){pos=raw.slice();touching=false;hit=null;}
 }
 state.position=pos;state.touching=touching;state.material=touching?hit.material:null;
 return {position:pos,hit,touching};
}
// Duration-weighted velocity history, independent of headset refresh rate.
export class VelocityHistory{
 constructor(seconds=LOCO.historySeconds){this.seconds=seconds;this.reset();}
 reset(){this.samples=[];this.duration=0;}
 add(delta,dt){if(dt<=0)return;this.samples.push({delta:delta.slice(),dt});this.duration+=dt;while(this.duration>this.seconds+1e-9){const a=this.samples[0],excess=this.duration-this.seconds;if(a.dt<=excess+1e-9){this.duration-=a.dt;this.samples.shift();}else{a.delta=mul(a.delta,(a.dt-excess)/a.dt);a.dt-=excess;this.duration-=excess;}}}
 average(){let sum=ZERO();for(const a of this.samples)sum=add(sum,a.delta);return mul(sum,1/this.seconds);}
}
// One movement update. All inputs are tracking-space positions already transformed
// into the current world space; root translations are applied exactly once.
export class GorillaMotor{
 constructor(){this.history=new VelocityHistory();this.reset();}
 reset(){this.velocity=ZERO();this.history.reset();this.lastHead=null;this.lastHeight=null;this.states={left:handState(),right:handState()};}
 step({head,tracked,h,boxes,dt}){
  dt=clamp(dt,.004,.033);let shift=ZERO(),normals=[];
  const move=d=>{const r=moveBody(add(head,shift),d,h,boxes);shift=add(shift,r.delta);normals.push(...r.normals);return r;};
  // Correct physical head motion before virtual displacement. Never count this
  // correction as a hand-powered jump.
  if(this.lastHead){const physical=sub(head,this.lastHead);if(len(physical)<.65){const safe=moveBody(this.lastHead,physical,h,boxes,this.lastHeight??h);shift=add(shift,sub(safe.delta,physical));}else{this.reset();}}
  const pre=shift.slice();
  this.velocity[1]=Math.max(-8,this.velocity[1]-LOCO.gravity*dt);
  const gravityMove=move(mul(this.velocity,dt));this.velocity=clipVelocity(this.velocity,gravityMove.normals);
  const current=side=>trackedHand(add(head,shift),add(tracked[side],shift));
  const first={};let sum=ZERO(),count=0;
  for(const side of ['left','right']){
   if(!tracked[side]){this.states[side]=handState();continue;}
   const st=this.states[side],raw=current(side);
   if(st.position&&len(sub(raw,st.position))>2){this.states[side]=handState();}
   const pass=initialHandPass(this.states[side],raw,boxes,dt);first[side]=pass;
   if(pass.touching)sum=add(sum,pass.push);
   if(pass.touching||this.states[side].touching)count++;
  }
  if(Object.values(first).some(a=>a.touching))this.velocity=ZERO();
  // Average two hands; do not add both forces and double the movement.
  const desired=limit(mul(sum,1/Math.max(1,count)),.24);
  const driven=move(desired);
  const output={};let any=false;
  for(const side of ['left','right']){
   if(!tracked[side])continue;
   const st=this.states[side],was=st.touching,old=st.position?.slice(),raw=current(side);
   const r=finalHandPass(st,add(head,shift),raw,boxes,count<2,first[side]);
   output[side]={...r,newHit:r.touching&&!was,strength:old?len(sub(raw,old))/dt:0};any ||= r.touching;
  }
  this.history.add(sub(shift,pre),dt);
  const average=this.history.average();
  if(any&&len(driven.delta)>.0005&&len(average)>LOCO.jumpThreshold){this.velocity=clipVelocity(limit(mul(average,LOCO.jumpMultiplier),LOCO.maxJumpSpeed),normals);}
  this.lastHead=add(head,shift);this.lastHeight=h;
  return {shift,head:this.lastHead.slice(),hands:output,velocity:this.velocity.slice()};
 }
}
