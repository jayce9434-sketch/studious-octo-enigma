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
export function handState(){return {anchor:null,normal:null,material:null,previous:null,position:null,lastSound:-Infinity};}
// Contact locks the visible hand to the surface. Pulling clear releases it;
// pushing against the locked hand moves the player instead of the hand.
export function solveHand(state,raw,boxes){
 const r=HAND_RADIUS;
 if(state.anchor){
  const difference=sub(raw,state.anchor),outward=dot(difference,state.normal);
  if(outward>.075||len(difference)>.75){state.anchor=null;state.normal=null;state.material=null;state.previous=raw.slice();}
  else {const push=sub(state.anchor,raw);if(outward>0)return {push:add(push,mul(state.normal,outward)),hit:null,held:true};return {push,hit:null,held:true};}
 }
 let result=state.previous?sweepSphere(state.previous,raw,r,boxes):resolveSphere(raw,r,boxes);
 if(!result.hit)result=resolveSphere(raw,r,boxes);
 if(result.hit){state.anchor=result.position.slice();state.normal=result.hit.normal.slice();state.material=result.hit.material;return {push:sub(state.anchor,raw),hit:result.hit,held:true};}
 return {push:ZERO(),hit:null,held:false};
}
