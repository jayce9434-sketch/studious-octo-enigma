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
// WebXR adaptation of the public GorillaLocomotion concept (MIT attribution
// retained in LICENSE-GorillaLocomotion.txt in the base repository).
// Unlike 0.1.1, contacts are unilateral constraints: a hand can push, but
// never pull a player back toward a stale contact when the controller lifts.
export const LOCO={armLength:1.5,gravity:9.81,historySeconds:.085,jumpThreshold:.65,jumpMultiplier:1.08,maxJumpSpeed:6.5,groundBrake:22,contactSkin:.012,releaseGap:.023,maxFrameMove:.38};
export function handState(){return {position:null,raw:null,normal:null,hit:null,touching:false};}
export function trackedHand(head,hand){return add(head,limit(sub(hand,head),LOCO.armLength));}
function near(p,boxes,skin=LOCO.contactSkin){let best=null;for(const b of boxes){const c=contact(p,HAND_RADIUS+skin,b);if(c&&(!best||c.depth>best.depth))best=c;}return best;}
function surface(p,boxes){return resolveSphere(p,HAND_RADIUS,boxes).position;}
function castFrom(start,end,boxes){return sweepSphere(start,end,HAND_RADIUS,boxes);}
export class VelocityHistory{
 constructor(seconds=LOCO.historySeconds){this.seconds=seconds;this.reset();}
 reset(){this.samples=[];this.duration=0;}
 add(delta,dt){if(dt<=0)return;this.samples.push({delta:delta.slice(),dt});this.duration+=dt;while(this.duration>this.seconds+1e-9){const a=this.samples[0],excess=this.duration-this.seconds;if(a.dt<=excess+1e-9){this.duration-=a.dt;this.samples.shift();}else{a.delta=mul(a.delta,(a.dt-excess)/a.dt);a.dt-=excess;this.duration-=excess;}}}
 average(){let sum=ZERO();for(const a of this.samples)sum=add(sum,a.delta);return mul(sum,1/this.seconds);}
}
export class GorillaMotor{
 constructor(){this.history=new VelocityHistory();this.reset();}
 reset(){this.velocity=ZERO();this.history.reset();this.lastHead=null;this.lastHeight=null;this.states={left:handState(),right:handState()};this.lastActive=false;this.launch=ZERO();}
 step({head,tracked,h,boxes,dt}){
  dt=clamp(dt,.004,.033);let shift=ZERO();
  const move=d=>{const r=moveBody(add(head,shift),d,h,boxes);shift=add(shift,r.delta);return r;};
  // The previous head is already in the translated world. Correct only new
  // real tracking motion; never count the root translation twice.
  if(this.lastHead){const physical=sub(head,this.lastHead);if(len(physical)<.65){const safe=moveBody(this.lastHead,physical,h,boxes,this.lastHeight??h);shift=add(shift,sub(safe.delta,physical));}else this.reset();}
  const current=side=>trackedHand(add(head,shift),add(tracked[side],shift));
  const before=shift.slice(), active={}, output={};
  for(const side of ['left','right']){
   if(!tracked[side]){this.states[side]=handState();continue;}
   const st=this.states[side],raw=current(side),old=st.raw;
   if(!old||len(sub(raw,old))>.65){const hit=near(raw,boxes);if(hit)active[side]={hit,push:sub(surface(raw,boxes),raw),strength:0};continue;}
   const change=sub(raw,old);
   if(st.touching&&st.normal){
    const outward=dot(change,st.normal),gap=dot(sub(raw,st.position),st.normal);
    // Clear on outward tracking motion BEFORE sweeping. Sweeping from the old
    // anchor otherwise rediscovers the old surface and cancels a fast swing.
    if(outward>.006 || gap>LOCO.releaseGap){continue;}
    const support=near(st.position,boxes);
    if(support){
     // Per-frame tangential stroke, not an accumulated anchor error. If the
     // body was blocked on the last frame there is no stored spring force.
     const tangent=sub(change,mul(st.normal,outward));
     const push=add(mul(tangent,-1),mul(st.normal,Math.max(0,-gap)));
     active[side]={hit:st.hit||support,push,strength:len(change)/dt};continue;
    }
   }
   const start=st.position||surface(old,boxes), cast=castFrom(start,raw,boxes);
   const hit=cast.hit||near(raw,boxes);
   if(hit&&dot(change,hit.normal)<=.004){
    const point=cast.hit?cast.position:surface(raw,boxes);
    active[side]={hit,push:sub(point,raw),strength:len(change)/dt};
   }
  }
  const contacts=Object.values(active);
  if(contacts.length){
   // Absolutely no inertial displacement during a planted stroke. Only hand
   // displacement drives the body. Gravity is handled when no hand supports it.
   if(!this.lastActive)this.history.reset();
   let desired=ZERO();for(const a of contacts)desired=add(desired,a.push);
   desired=limit(mul(desired,1/contacts.length),LOCO.maxFrameMove);
   const driven=move(desired);
   this.history.add(driven.delta,dt);
   const average=this.history.average();
   this.launch=len(average)>=LOCO.jumpThreshold?clipVelocity(limit(mul(average,LOCO.jumpMultiplier),LOCO.maxJumpSpeed),driven.normals):ZERO();
   this.velocity=ZERO();
  }else{
   if(this.lastActive){this.velocity=this.launch.slice();this.history.reset();this.launch=ZERO();}
   // Ground friction stops horizontal coasting. Air momentum is retained.
   const grounded=bodyParts(add(head,shift),h).some(part=>boxes.some(b=>{const c=contact(add(part.p,[0,-.015,0]),part.r,b);return c&&c.normal[1]>.55;}));
   if(grounded&&this.velocity[1]<=.05){const speed=Math.hypot(this.velocity[0],this.velocity[2]);const factor=speed>0?Math.max(0,speed-LOCO.groundBrake*dt)/speed:0;this.velocity[0]*=factor;this.velocity[2]*=factor;}
   this.velocity[1]=Math.max(-9,this.velocity[1]-LOCO.gravity*dt);
   const motion=move(mul(this.velocity,dt));this.velocity=clipVelocity(this.velocity,motion.normals);
  }
  for(const side of ['left','right']){
   if(!tracked[side])continue;
   const st=this.states[side],raw=current(side),a=active[side],was=st.touching;
   let point=surface(raw,boxes),hit=null;
   if(a){
    // Revalidate at the new root. Never carry a phantom contact across a
    // collision, a ledge, or disagreement between the two controllers.
    hit=near(point,boxes);if(hit&&len(sub(raw,point))>.25)hit=null;
   }
   // An inactive hand follows tracking immediately; only its visible sphere
   // is depenetrated. It cannot re-anchor from the old world-space position.
   st.raw=raw.slice();st.position=point;st.touching=!!hit;st.hit=hit;st.normal=hit?.normal||null;
   output[side]={position:point,hit,touching:!!hit,newHit:!!hit&&!was,strength:a?.strength||0};
  }
  this.lastActive=Object.values(this.states).some(st=>st.touching);
  // If contact disappeared during movement, carry this stroke's launch on the
  // following frame, but never apply it while a hand is planted.
  if(contacts.length&&!this.lastActive){this.velocity=this.launch.slice();this.launch=ZERO();this.history.reset();}
  this.lastHead=add(head,shift);this.lastHeight=h;
  return {shift,head:this.lastHead.slice(),hands:output,velocity:this.velocity.slice()};
 }
}
