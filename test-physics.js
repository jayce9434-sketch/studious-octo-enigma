import assert from 'node:assert/strict';
import {box,contact,sweepSphere,resolveSphere,moveBody,handState,initialHandPass,finalHandPass,add,clipVelocity,HAND_RADIUS,GorillaMotor,VelocityHistory,trackedHand,iterativeCast} from './physics.js';
const floor=box([0,-.2,0],[20,.4,20],'grass');
const wall=box([2,1.5,0],[.2,3,8],'metal');
const ramp=box([0,1,0],[4,.25,3],'wood',Math.PI/6);
const almost=(a,b,tol=.002)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
const tests=[];function test(name,fn){fn();tests.push(name);console.log('PASS '+name);}
test('floor contact normal and material',()=>{const h=contact([0,.05,0],.09,floor);assert.equal(h.material,'grass');almost(h.normal[1],1);almost(h.depth,.04);});
test('fast sweep stops at thin wall',()=>{const h=sweepSphere([0,1,0],[5,1,0],.09,[wall]);assert.equal(h.hit.material,'metal');almost(h.position[0],1.81);assert.ok(h.hit.normal[0]<-.99);});
test('hand cannot tunnel downward through floor',()=>{const h=sweepSphere([0,1,0],[0,-1,0],.09,[floor]);almost(h.position[1],.09);assert.equal(h.hit.material,'grass');});
test('sphere inside obstacle resolves outward',()=>{const h=resolveSphere([2,1,0],.09,[wall]);assert.ok(!contact(h.position,.09,wall));});
test('ramp uses angled surface normal',()=>{const h=sweepSphere([0,2,0],[0,0,0],.09,[ramp]);assert.equal(h.hit.material,'wood');almost(h.hit.normal[0],-.5);almost(h.hit.normal[1],Math.sqrt(3)/2);});
test('body stops on floor at selected height',()=>{const h=moveBody([0,2,0],[0,-3,0],1.35,[floor]);almost(2+h.delta[1],1.34);});
test('body cannot pass through wall',()=>{const h=moveBody([0,1.35,0],[4,0,0],1.35,[floor,wall]);almost(h.delta[0],1.63);});
test('body can crouch without pushing floor upward',()=>{const h=moveBody([0,1.35,0],[0,-.55,0],.80,[floor],1.35);almost(h.delta[1],-.55);});
test('gravity velocity is removed on floor collision',()=>{const v=clipVelocity([1,-2,0],[[0,1,0]]);assert.deepEqual(v,[1,0,0]);});
test('first hand contact produces upward displacement',()=>{const st=handState();st.position=[0,.25,0];const r=initialHandPass(st,[0,-.1,0],[floor],1/90);assert.ok(r.touching);assert.equal(r.hit.material,'grass');assert.ok(r.push[1]>.18);});
test('planted hand converts horizontal arm motion into body motion',()=>{const st=handState();st.position=[0,.0902,0];st.touching=true;const r=initialHandPass(st,[-.24,.06,0],[floor],1/90);assert.ok(r.touching);almost(r.push[0],.24);});
test('lifting away releases immediately',()=>{const st=handState();st.position=[0,.0902,0];st.touching=true;const raw=[0,.25,0];const r=initialHandPass(st,raw,[floor],1/90);assert.equal(r.touching,false);assert.equal(finalHandPass(st,[0,1.35,0],raw,[floor],true,r).touching,false);});
test('reach is limited',()=>{almost(trackedHand([0,1,0],[4,1,0])[0],1.5);});
test('velocity history is refresh-rate independent',()=>{for(const hz of [72,90,120]){const v=new VelocityHistory();for(let i=0;i<hz;i++)v.add([2/hz,0,0],1/hz);almost(v.average()[0],2);}});
function sim(sides=['left'],hz=90){const m=new GorillaMotor(),dt=1/hz;let root=[0,0,0],local={left:[-.25,.09,0],right:[.25,.09,0]};return {m,local,get root(){return root;},step(){const tracked={};for(const side of sides)tracked[side]=add(root,local[side]);const r=m.step({head:add(root,[0,1.35,0]),tracked,h:1.35,boxes:[floor],dt});root=add(root,r.shift);return r;}};}
test('stationary grounded hands remain stable for 2 seconds',()=>{const s=sim(['left','right']);for(let i=0;i<180;i++)s.step();assert.ok(Math.abs(s.root[1])<.025,JSON.stringify(s.root));assert.ok(Math.abs(s.root[0])<.001);});
test('one-hand ground stroke translates player',()=>{const s=sim();for(let i=0;i<20;i++)s.step();for(let i=0;i<12;i++){s.local.left[2]+=.025;s.step();}assert.ok(s.root[2]<-.19,JSON.stringify(s.root));});
test('two equivalent hand strokes do not double displacement',()=>{const a=sim(),b=sim(['left','right']);for(let i=0;i<20;i++){a.step();b.step();}for(let i=0;i<12;i++){for(const x of [a,b]){x.local.left[2]+=.025;x.local.right[2]+=.025;x.step();}}almost(a.root[2],b.root[2],.03);});
test('release carries forward momentum',()=>{const s=sim();for(let i=0;i<20;i++)s.step();for(let i=0;i<12;i++){s.local.left[2]+=.035;s.step();}const before=s.root[2];s.local.left[1]+=.3;const r=s.step();assert.equal(r.hands.left.touching,false);for(let i=0;i<8;i++)s.step();assert.ok(s.root[2]<before-.1,JSON.stringify(s.root));});
console.log(`${tests.length} collision/locomotion tests passed.`);
