import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import {add,sub,mul,dot,len,limit,clamp,ZERO,box,HAND_RADIUS,GorillaMotor} from './physics.js?v=012';

const $=id=>document.getElementById(id), enter=$('enter');
const storageKey='gora-v3-movement-settings-v1';
const defaults={height:1.35,volume:.75,completed:false};
let settings={...defaults}, storageOK=true;
try{const raw=JSON.parse(localStorage.getItem(storageKey)||'{}');settings={height:clamp(Number.isFinite(raw.height)?raw.height:defaults.height,.75,2.10),volume:clamp(Number.isFinite(raw.volume)?raw.volume:defaults.volume,0,1),completed:raw.completed===true};}catch{storageOK=false;}
function save(){try{localStorage.setItem(storageKey,JSON.stringify(settings));storageOK=true;}catch{storageOK=false;}}
const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=T.SRGBColorSpace;
renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local-floor');renderer.xr.setFramebufferScaleFactor(1.0);
renderer.domElement.className='game';document.body.prepend(renderer.domElement);
const scene=new T.Scene();scene.background=new T.Color('#a2bec8');scene.fog=new T.Fog('#a2bec8',23,55);
const camera=new T.PerspectiveCamera(70,innerWidth/innerHeight,.035,65),rig=new T.Group();scene.add(rig);rig.add(camera);
scene.add(new T.HemisphereLight(0xdff5ff,0x6a6856,2.1));const sun=new T.DirectionalLight(0xffe7c1,2.0);sun.position.set(-6,14,8);scene.add(sun);
const boxes=[];
const materials={concrete:new T.MeshStandardMaterial({color:0x8c9a9e,roughness:.95}),grass:new T.MeshStandardMaterial({color:0x568a54,roughness:1}),wood:new T.MeshStandardMaterial({color:0xa67b51,roughness:.92}),metal:new T.MeshStandardMaterial({color:0x627e90,roughness:.5,metalness:.25})};
const edges={concrete:0x5e7078,grass:0x416a3f,wood:0x795b3f,metal:0x425964};
const spawn=[0,0,5.5];
function block(center,size,kind,angle=0){const geom=new T.BoxGeometry(...size),mesh=new T.Mesh(geom,materials[kind]);mesh.position.set(...center);mesh.rotation.z=angle;scene.add(mesh);const outline=new T.LineSegments(new T.EdgesGeometry(geom),new T.LineBasicMaterial({color:edges[kind],transparent:true,opacity:.65}));mesh.add(outline);boxes.push(box(center,size,kind,angle));return mesh;}
// Flat test arena. Four adjacent, flush materials. No hidden overlapping floors.
block([-4.5,-.2,-4],[9,.4,8],'grass');block([4.5,-.2,-4],[9,.4,8],'metal');block([-4.5,-.2,4],[9,.4,8],'wood');block([4.5,-.2,4],[9,.4,8],'concrete');
block([-9.15,1.6,0],[.3,3.2,16.6],'concrete');block([9.15,1.6,0],[.3,3.2,16.6],'concrete');block([0,1.6,-8.15],[18,.3+2.9,.3],'concrete');block([0,1.6,8.15],[18,3.2,.3],'concrete');
// Low blocks, stairs, ramp, and climbing wall.
block([-5.6,.23,4],[1.8,.46,1.8],'wood');block([-5.6,.52,2.25],[1.8,1.04,1.3],'wood');block([-5.6,.81,.7],[1.8,1.62,1.45],'wood');
block([4.4,.35,4],[1.7,.7,1.7],'concrete');block([6.6,.65,2.4],[1.8,1.3,1.8],'metal');block([4.8,1.4,-1.4],[.45,2.8,4.0],'metal');
block([-3,.88,-4.7],[4,.25,2.5],'wood',Math.PI*25/180);block([.15,.91,-4.7],[2.7,1.82,2.5],'wood');
block([6.4,.25,-5.4],[1.5,.5,1.5],'grass');block([7.1,.5,-6.8],[1.5,1,1.5],'grass');
block([-7.25,1.5,-4.6],[.5,3,3.1],'concrete');
function label(text,x,y,z,color='#ecfff1',scale=1){const c=document.createElement('canvas');c.width=512;c.height=128;const ctx=c.getContext('2d');ctx.fillStyle='#132326';ctx.fillRect(0,0,512,128);ctx.strokeStyle='#80c6a7';ctx.lineWidth=5;ctx.strokeRect(4,4,504,120);ctx.fillStyle=color;ctx.font='bold 36px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,256,64,480);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;const sp=new T.Sprite(new T.SpriteMaterial({map:tex,depthTest:true}));sp.position.set(x,y,z);sp.scale.set(2.6*scale,.65*scale,1);scene.add(sp);}
label('WOOD / STEPS',-5.6,2.15,2);label('STONE / BLOCKS',4.4,1.45,4);label('METAL / WALL',4.8,3.25,-1.4);label('GRASS',-5,1.1,-6);label('RAMP / PLATFORM',-1.4,2.6,-4.7);label('GORA V3 • MOVEMENT LAB',0,2.6,-7.5,'#b6f4cc',1.6);
// Spawn marker and ground grid markings are decorative only.
const ring=new T.Mesh(new T.RingGeometry(.42,.49,48),new T.MeshBasicMaterial({color:0xc6ffbf,side:T.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.set(0,.004,5.5);scene.add(ring);
const hands={left:makeHand(0xd1e6d3),right:makeHand(0xd1e6d3)};
function makeHand(color){const mesh=new T.Mesh(new T.SphereGeometry(HAND_RADIUS,20,14),new T.MeshStandardMaterial({color,roughness:.65}));mesh.visible=false;scene.add(mesh);const geom=new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3(0,0,-1)]);const ray=new T.Line(geom,new T.LineBasicMaterial({color:0xb4ffdf,transparent:true,opacity:.9,depthTest:false}));ray.visible=false;ray.renderOrder=101;ray.frustumCulled=false;scene.add(ray);return {mesh,ray,lastSound:-Infinity,source:null,local:null,rayPose:null,trigger:false,y:false,hover:null};}
const audioFiles={wood:'Wood Hit.mp3',concrete:'Concrete Stone Hit.mp3',metal:'Metal Hit.mp3',grass:'Grass Hit.mp3'};
let audioContext=null;const buffers={};let audioProblems=[];
function playHit(kind,strength){if(!audioContext||audioContext.state!=='running'||!buffers[kind]||settings.volume===0)return;try{const src=audioContext.createBufferSource(),gain=audioContext.createGain();src.buffer=buffers[kind];gain.gain.value=settings.volume*clamp(.24+strength*.19,.24,.8);src.connect(gain).connect(audioContext.destination);src.start();}catch{}}
function progress(n,text){$('progress').style.width=n+'%';$('progressText').textContent=n+'%';$('status').textContent=text;}
async function loadAudio(){try{const AC=window.AudioContext||window.webkitAudioContext;audioContext=new AC();}catch{audioProblems.push('Web Audio unavailable');return;}let count=0;await Promise.all(Object.entries(audioFiles).map(async ([kind,name])=>{try{const r=await fetch('./Audio/'+encodeURIComponent(name),typeof AbortSignal.timeout==='function'?{signal:AbortSignal.timeout(12000)}:{});if(!r.ok)throw Error('HTTP '+r.status);buffers[kind]=await audioContext.decodeAudioData(await r.arrayBuffer());}catch(e){audioProblems.push(name+': '+e.message);}finally{count++;progress(20+count*17,'Loading surface audio ('+count+'/4)…');}}));}
// VR menu canvas: all buttons can be selected using either controller's ray.
const panelCanvas=document.createElement('canvas');panelCanvas.width=1024;panelCanvas.height=760;const ctx=panelCanvas.getContext('2d');const panelTexture=new T.CanvasTexture(panelCanvas);panelTexture.colorSpace=T.SRGBColorSpace;
const panel=new T.Mesh(new T.PlaneGeometry(1.28,.95),new T.MeshBasicMaterial({map:panelTexture,side:T.FrontSide,depthTest:false}));panel.renderOrder=100;panel.visible=false;scene.add(panel);
let menuOpen=false,firstMenu=false,hovered=null;const buttons=[{id:'h-',x:80,y:235,w:160,h:100,label:'−'},{id:'h+',x:784,y:235,w:160,h:100,label:'+'},{id:'v-',x:80,y:375,w:160,h:88,label:'−'},{id:'v+',x:784,y:375,w:160,h:88,label:'+'},{id:'cal',x:80,y:490,w:420,h:83,label:'RE-CALIBRATE'},{id:'reset',x:524,y:490,w:420,h:83,label:'RESET POSITION'},{id:'close',x:80,y:600,w:864,h:96,label:'SAVE & PLAY'}];
function drawMenu(){ctx.fillStyle='#102025';ctx.fillRect(0,0,1024,760);ctx.strokeStyle='#5c897e';ctx.lineWidth=7;ctx.strokeRect(4,4,1016,752);ctx.fillStyle='#a4e9c5';ctx.font='bold 26px system-ui';ctx.textAlign='left';ctx.fillText('GORA V3 / MOVEMENT LAB',80,62);ctx.fillStyle='#f1faf4';ctx.font='bold 58px system-ui';ctx.fillText(firstMenu?'WELCOME / SETTINGS':'SETTINGS',80,132);ctx.fillStyle='#b3c9c3';ctx.font='27px system-ui';ctx.fillText('Point and press trigger • Y opens or closes this menu',80,185);ctx.textAlign='center';ctx.fillStyle='#b4d9cf';ctx.font='26px system-ui';ctx.fillText('VIRTUAL EYE HEIGHT',512,252);ctx.fillStyle='white';ctx.font='bold 62px system-ui';ctx.fillText(settings.height.toFixed(2)+' m',512,318);ctx.font='26px system-ui';ctx.fillStyle='#b4d9cf';ctx.fillText('HIT SOUND VOLUME',512,395);ctx.font='bold 48px system-ui';ctx.fillStyle='white';ctx.fillText(Math.round(settings.volume*100)+'%',512,450);for(const b of buttons){ctx.fillStyle=b.id===hovered?'#dcffe1':b.id==='close'?'#a5e6bd':'#2b484b';ctx.fillRect(b.x,b.y,b.w,b.h);ctx.strokeStyle='#628f83';ctx.lineWidth=2;ctx.strokeRect(b.x,b.y,b.w,b.h);ctx.fillStyle=b.id===hovered||b.id==='close'?'#10251b':'#f1fff4';ctx.font=b.id.length===2&&b.id!=='cal'?'bold 56px system-ui':'bold 31px system-ui';ctx.textBaseline='middle';ctx.fillText(b.label,b.x+b.w/2,b.y+b.h/2);ctx.textBaseline='alphabetic';}ctx.font='22px system-ui';ctx.fillStyle='#adcac0';ctx.fillText(storageOK?'Height & volume saved on this device.':'Storage unavailable; settings last for this session.',512,730);panelTexture.needsUpdate=true;}
let root=spawn.slice(),offsetY=0,headLocal=null,headQuat=new T.Quaternion(),headWorld=null,lastHead=null,initialized=false,lastTime=0,simTime=0;
const arr=p=>[p.x,p.y,p.z];const world=p=>add(p,[root[0],root[1]+offsetY,root[2]]);
const motor=new GorillaMotor();
function clearHands(){motor.reset();for(const h of Object.values(hands))h.lastSound=-Infinity;lastHead=null;}
function syncRig(){rig.position.set(root[0],root[1]+offsetY,root[2]);rig.updateMatrixWorld(true);}
function placeMenu(){if(!headWorld)return;const f=new T.Vector3(0,0,-1).applyQuaternion(headQuat);f.y=0;if(f.lengthSq()<.01)f.set(0,0,-1);f.normalize();const pos=new T.Vector3(...headWorld);panel.position.copy(pos).addScaledVector(f,1.65);panel.position.y-=.14;panel.lookAt(pos.x,panel.position.y,pos.z);panel.updateMatrixWorld(true);}
function openMenu(first=false){menuOpen=true;firstMenu=first;panel.visible=true;hovered=null;clearHands();placeMenu();drawMenu();}
function closeMenu(){if(!menuOpen)return;menuOpen=false;firstMenu=false;panel.visible=false;settings.completed=true;save();clearHands();for(const h of Object.values(hands))h.ray.visible=false;}
function calibrate(newHeight=settings.height,reset=false){if(!headLocal)return;const oldFloor=root[1]+offsetY+headLocal[1]-settings.height;settings.height=clamp(newHeight,.75,2.10);if(reset)root=[spawn[0]-headLocal[0],0,spawn[2]-headLocal[2]];else root[1]=oldFloor;offsetY=settings.height-headLocal[1];headWorld=world(headLocal);clearHands();syncRig();save();if(menuOpen)placeMenu();}
function action(id){if(id==='h-')calibrate(Math.round((settings.height-.05)*100)/100);else if(id==='h+')calibrate(Math.round((settings.height+.05)*100)/100);else if(id==='v-'){settings.volume=clamp(Math.round((settings.volume-.1)*100)/100,0,1);save();}else if(id==='v+'){settings.volume=clamp(Math.round((settings.volume+.1)*100)/100,0,1);save();}else if(id==='cal')calibrate();else if(id==='reset')calibrate(settings.height,true);else if(id==='close')closeMenu();drawMenu();}
const raycaster=new T.Raycaster();
function menuRay(h){h.ray.visible=menuOpen&&!!h.rayPose;if(!h.ray.visible)return null;const t=h.rayPose.transform;const start=new T.Vector3(...world(arr(t.position))),q=t.orientation;const dir=new T.Vector3(0,0,-1).applyQuaternion(new T.Quaternion(q.x,q.y,q.z,q.w)).normalize();raycaster.set(start,dir);const hit=raycaster.intersectObject(panel,false)[0];const end=hit?hit.point:start.clone().addScaledVector(dir,2.5);h.ray.geometry.attributes.position.setXYZ(0,start.x,start.y,start.z);h.ray.geometry.attributes.position.setXYZ(1,end.x,end.y,end.z);h.ray.geometry.attributes.position.needsUpdate=true;if(!hit?.uv)return null;const x=hit.uv.x*1024,y=(1-hit.uv.y)*760;return buttons.find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)?.id||null;}
function readSources(frame,space){for(const h of Object.values(hands)){h.source=null;h.local=null;h.rayPose=null;}for(const src of frame.session.inputSources){const h=hands[src.handedness];if(!h||src.targetRayMode!=='tracked-pointer')continue;h.source=src;const pose=frame.getPose(src.gripSpace||src.targetRaySpace,space);if(pose)h.local=arr(pose.transform.position);h.rayPose=frame.getPose(src.targetRaySpace,space);}}
function inputEdges(){let toggle=false;const presses=[];for(const [side,h] of Object.entries(hands)){const buttons=h.source?.gamepad?.buttons;const y=side==='left'&&!!buttons?.[5]?.pressed;const trigger=!!buttons?.[0]?.pressed;if(y&&!h.y)toggle=true;if(trigger&&!h.trigger)presses.push(h);h.y=y;h.trigger=trigger;}return {toggle,presses};}
function rawHand(h){return world(h.local);}
function simulate(dt){
 const head=world(headLocal),tracked={};
 for(const [side,h] of Object.entries(hands))if(h.local)tracked[side]=rawHand(h);
 const r=motor.step({head,tracked,h:Math.max(.28,head[1]-root[1]),boxes,dt});
 root=add(root,r.shift);
 for(const [side,h] of Object.entries(hands)){
  const hand=r.hands[side];h.mesh.visible=!!hand;if(!hand)continue;
  h.mesh.position.set(...hand.position);
  if(hand.newHit&&hand.hit&&simTime-h.lastSound>.105){playHit(hand.hit.material,hand.strength);h.lastSound=simTime;}
 }
 headWorld=r.head;lastHead=headWorld.slice();
 if(headWorld[1]<-4||Math.abs(headWorld[0])>18||Math.abs(headWorld[2])>18)calibrate(settings.height,true);
}
function render(time,frame){const dt=clamp((time-(lastTime||time-11.1))/1000,.004,.033);lastTime=time;simTime+=dt;
 if(frame&&renderer.xr.isPresenting){const space=renderer.xr.getReferenceSpace();const pose=space&&frame.getViewerPose(space);if(pose){headLocal=arr(pose.transform.position);const q=pose.transform.orientation;headQuat.set(q.x,q.y,q.z,q.w);if(!initialized){root=[spawn[0]-headLocal[0],0,spawn[2]-headLocal[2]];offsetY=settings.height-headLocal[1];headWorld=world(headLocal);initialized=true;clearHands();if(!settings.completed)openMenu(true);}
 readSources(frame,space);headWorld=world(headLocal);const inputs=inputEdges();if(inputs.toggle){if(menuOpen)closeMenu();else openMenu();}
 if(menuOpen){headWorld=world(headLocal);let nextHover=null;for(const h of Object.values(hands)){h.mesh.visible=!!h.local;if(h.local)h.mesh.position.set(...rawHand(h));h.hover=menuRay(h);if(h.hover)nextHover=h.hover;}if(nextHover!==hovered){hovered=nextHover;drawMenu();}if(!inputs.toggle){const clicked=inputs.presses.find(h=>h.hover);if(clicked)action(clicked.hover);}lastHead=world(headLocal);}
 else{for(const h of Object.values(hands))h.ray.visible=false;simulate(dt);}syncRig();
 }else{for(const h of Object.values(hands)){h.mesh.visible=false;h.ray.visible=false;}clearHands();}}
 renderer.render(scene,camera);
}
// Desktop is a static preview only. No keyboard/mouse locomotion.
camera.position.set(0,3.0,7.1);camera.lookAt(0,1,-3);renderer.setAnimationLoop(render);
addEventListener('resize',()=>{if(!renderer.xr.isPresenting){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);}});
renderer.xr.addEventListener('sessionend',()=>{initialized=false;menuOpen=false;panel.visible=false;clearHands();for(const h of Object.values(hands)){h.mesh.visible=false;h.ray.visible=false;h.y=false;h.trigger=false;}rig.position.set(0,0,0);camera.position.set(0,3,7.1);camera.lookAt(0,1,-3);$('overlay').hidden=false;$('tag').style.display='none';enter.disabled=false;enter.textContent='ENTER VR';$('status').textContent='Ready to re-enter the movement lab.';});
async function initialize(){progress(20,'Building movement test arena…');await loadAudio();progress(92,'Checking WebXR support…');let supported=false;try{supported=!!navigator.xr&&await navigator.xr.isSessionSupported('immersive-vr');}catch(e){$('error').textContent=e.message;}progress(100,supported?'Movement lab ready.':'VR headset/browser required.');if(audioProblems.length)$('error').textContent='Some contact audio could not load:\n'+audioProblems.join('\n');enter.textContent=supported?'ENTER VR':'VR NOT AVAILABLE';enter.disabled=!supported;if(!supported)$('note').textContent='Open this HTTPS page in a WebXR-capable headset browser (such as Meta Quest Browser). Desktop play is not supported.';}
enter.addEventListener('click',async()=>{enter.disabled=true;enter.textContent='STARTING VR…';$('error').textContent='';try{audioContext?.resume().catch(()=>{});const session=await navigator.xr.requestSession('immersive-vr',{requiredFeatures:['local-floor']});try{camera.position.set(0,0,0);camera.quaternion.identity();rig.position.set(0,0,0);initialized=false;lastTime=0;await renderer.xr.setSession(session);$('overlay').hidden=true;$('tag').style.display='block';}catch(e){await session.end().catch(()=>{});throw e;}}catch(e){enter.disabled=false;enter.textContent='ENTER VR';$('status').textContent='Unable to enter VR. Try again.';$('error').textContent=e.message;}});
initialize().catch(e=>{$('status').textContent='Loading failed.';$('error').textContent=e.message;enter.textContent='RELOAD TO RETRY';});
