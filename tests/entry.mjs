import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as THREE from 'three';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createCarInteraction } from '../src/carInteraction.js';
import { createHeroLoop, HERO_SHOTS } from '../src/heroLoop.js';
import { createCameraRig } from '../src/cameraRig.js';
import { createInstruments } from '../src/instruments.js';
import { interiorCamPos } from '../src/positions.js';
const aspect=Number(process.argv[3])||16/9;
const reduced=process.argv.includes('--reduced');
let now=0;
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:512,height:512});
globalThis.window=new EventTarget();
window.matchMedia=()=>({matches:reduced});
const element={classList:{toggle(){},contains(){return false;},add(){},remove(){}}};
globalThis.document={body:element,getElementById:()=>element,querySelector:()=>element};
globalThis.requestAnimationFrame=fn=>fn();
const canvas=new EventTarget();
canvas.style={};
canvas.ownerDocument=window;
canvas.getRootNode=()=>window;
canvas.getBoundingClientRect=()=>({top:0,left:0,width:720*aspect,height:720});
const renderer={domElement:canvas};
const camera=new THREE.PerspectiveCamera(45,aspect,.1,1000);
camera.position.set(3.3,.55,1);
const lens={uniforms:{strength:{value:.30},zoom:{value:1.12}}};
const cameraRig=createCameraRig({camera,renderer,lens,screenFrame:element,kickFilterRepaint(){}});
const bytes=fs.readFileSync(process.argv[2]);
const car=(await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene;
const named=name=>car.getObjectByName(name);
const panelCount=named('Object_257').geometry.index.count;
const spill=new THREE.PointLight(0xffffff,0);spill.name='stereo-light';car.add(spill);
let stereoOn=false;
const stereo={setPower(on){stereoOn=on;}};
let gauges;
const carEffects={setClimate:s=>gauges.setClimate(s),setPhase:(...args)=>gauges.setPhase(...args),clickHeadlight:()=>false,startCluster:(...args)=>gauges.startCluster(...args),stopCluster:()=>gauges.stopCluster()};
const controls=createCarInteraction({camera,renderer,cameraRig,carEffects,stereo,musicPlayer:{pause(){}}});
controls.setCarModel(car);
const tip = named('Exhaust_tip'), pipeRest = tip.position.clone();
const vapor = named('Exhaust vapor');
assert(reduced ? !vapor : !vapor.visible);
gauges=createInstruments(car,reduced);
assert.equal(named('driver-hinge').children.length,17);
assert.equal(panelCount,named('Object_257').geometry.index.count+named('driver-panel-257').geometry.index.count);
const hinge=named('driver-hinge');
const cluster=named('Object_198').material.uniforms.power;
const climate=named('Object_180').material.uniforms.power;
globalThis.performance={now:()=>now};
function tick(ms){
  now=ms;
  if(cameraRig.getState()==='transitioning')cameraRig.updateTransition();
  if(cameraRig.getState()==='interior')cameraRig.applyLook();
  controls.update(now);
  gauges.update(now);
  car.updateMatrixWorld(true);
  camera.updateMatrixWorld(true);
}
function click(ndc={x:0,y:0},dx=0){
  const x=(1+ndc.x)*360*aspect,y=(1-ndc.y)*360;
  for(const type of ['pointerdown','click']){
    canvas.dispatchEvent(Object.assign(new Event(type),{clientX:type==='click'?x:x+dx,clientY:y,pointerType:'mouse'}));
    if(type==='pointerdown')window.dispatchEvent(new Event('pointerup'));
  }
}
const escape=()=>window.dispatchEvent(Object.assign(new Event('keydown'),{key:'Escape'}));
const projected=()=>new THREE.Vector3(-.49,.57,.415).project(camera);
camera.lookAt(0,.6,0);
tick(-1500);
click(undefined,22);
assert.equal(cameraRig.getState(),'exterior');
click();
assert.equal(cameraRig.getDestination(),'doorway');
tick(-800);
assert(hinge.rotation.y>0);
tick(1700);
assert.equal(cameraRig.getState(),'doorway');
assert.equal(hinge.rotation.y,1.10);
assert(named('dome-light').intensity>0);
assert.equal(stereoOn,false);
assert.equal(cluster.value,0);
click();
assert.equal(cameraRig.getDestination(),'interior');
tick(2700);
tick(3900);
assert.equal(cameraRig.getState(),'interior');
assert(camera.position.distanceTo(interiorCamPos)<.001);
assert.equal(hinge.rotation.y,0);
assert.equal(climate.value+cluster.value+spill.intensity,0);
assert(Math.abs(projected().x)<.9 && Math.abs(projected().y)<.9);
tick(4250);
assert.equal(named('dome-light').intensity,0);
const tach=named('Object_177'),zero=tach.quaternion.clone();
click(projected(),30);
assert(!stereoOn);
click(projected());
tick(4900);
assert(stereoOn && spill.intensity>0 && cluster.value>0 && climate.value>0);
assert(named('ignition-key').quaternion.angleTo(new THREE.Quaternion())>.5);
tick(6400);
assert.equal(controls.phase,'accessory');
assert(tach.quaternion.angleTo(zero)<.001);
function keyDown(){
  const {x,y}=projected();
  canvas.dispatchEvent(Object.assign(new Event('pointerdown'),{clientX:(1+x)*360*aspect,clientY:(1-y)*360,pointerType:'touch',pointerId:1}));
}
function keyUp(){
  window.dispatchEvent(Object.assign(new Event('pointerup'),{pointerId:1}));
  const {x,y}=projected();
  canvas.dispatchEvent(Object.assign(new Event('click'),{clientX:(1+x)*360*aspect,clientY:(1-y)*360}));
}
keyDown();tick(7000);assert.equal(controls.phase,'cranking');assert(climate.value<.6);
keyUp();tick(7180);assert.equal(controls.phase,'accessory');assert(stereoOn);
keyDown();tick(7580);window.dispatchEvent(new Event('blur'));assert.equal(controls.phase,'accessory');
keyDown();tick(9000);assert.equal(controls.phase,'running');keyUp();tick(11000);
assert(tach.quaternion.angleTo(zero)>.22);
const hit=(x,y,z)=>click(new THREE.Vector3(x,y,z).project(camera));
hit(-.021,.618,.489);tick(11100);
assert(named('hazard-arrow-1').visible);assert.equal(named('Object_302').material.emissiveIntensity,2.2);
tick(11500);assert(!named('hazard-arrow-1').visible);
tick(11900);assert(named('hazard-arrow--1').visible);
hit(-.021,.618,.489);assert(!named('hazard-arrow-1').visible);
hit(.023,.672,.504);tick(12000);assert.equal(controls.settings.fan,3);
hit(-.018,.678,.506);tick(12100);assert.equal(controls.settings.temp,18.5);
hit(-.018,.663,.502);tick(12150);assert.equal(controls.settings.temp,18);
hit(.064,.676,.499);assert.equal(controls.settings.mode,1);
hit(-.052,.675,.499);assert.equal(controls.settings.fan,0);
hit(-.07,.675,.499);assert.equal(controls.settings.fan,2);
click(projected());tick(12300);
assert(!stereoOn);
assert.equal(cluster.value+climate.value+spill.intensity,0);
click(projected());
tick(13500);
assert(stereoOn);
function glide(duration,expected){
  const start=now;
  let last=camera.position.clone(),q=camera.quaternion.clone();
  for(let dt=0;dt<=duration;dt+=20){
    tick(start+dt);
    if(!reduced){
      assert(last.distanceTo(camera.position)<.23,'abrupt camera displacement at '+now);
      assert(q.angleTo(camera.quaternion)<.12,'abrupt camera turn at '+now);
    }
    last.copy(camera.position);q.copy(camera.quaternion);
  }
  assert.equal(cameraRig.getState(),expected);
}
escape();glide(1900,'doorway');
assert(stereoOn && cluster.value && spill.intensity);
assert.equal(controls.phase,'accessory');
const hero=createHeroLoop(camera);
cameraRig.setHooks({onEnterExterior:target=>hero.start(target)});
const doorEye=camera.position.clone(),doorPose=camera.quaternion.clone();
escape();
for(let i=0;i<=1200;i+=20){
  tick(15400+i);
  assert(camera.position.distanceTo(doorEye)<1e-5);
  assert(camera.quaternion.angleTo(doorPose)<1e-5);
  if(!reduced && i<600)assert.equal(lens.uniforms.strength.value,0);
  if(!reduced && i===300)assert(hinge.rotation.y>0 && hinge.rotation.y<1.1);
}
assert.equal(cameraRig.getState(),'exterior');
tick(17800);hero.update();
assert(camera.position.distanceTo(doorEye)<.5);
assert(camera.position.x<0);
assert.equal(hinge.rotation.y,0);
assert.equal(controls.phase,'accessory');
if(!reduced){
  now=20200;hero.update();
  assert(camera.position.equals(HERO_SHOTS[0].startPos));
}
camera.lookAt(0,.6,0);tick(20500);click();glide(3000,'doorway');
click();glide(1800,'interior');
assert.equal(controls.phase,'accessory');
assert(stereoOn);
window.dispatchEvent(Object.assign(new Event('keydown'),{key:'o'}));
assert.equal(controls.phase,'off');
// The vent is separate from the latch, even though both share the same mesh.
camera.lookAt(-.67,.69,.424);camera.updateMatrixWorld(true);
click();assert.equal(cameraRig.getState(),'interior');
camera.lookAt(-.70,.709,.218);camera.updateMatrixWorld(true);
click();tick(27300);
assert.equal(cameraRig.getState(),'doorway');
assert.equal(hinge.rotation.y,1.10);
assert(named('dome-light').intensity>0);
assert(!stereoOn);
assert.equal(cluster.value+climate.value+spill.intensity,0);
click();tick(29200);tick(29600);
click(projected());tick(30100);keyDown();tick(31700);keyUp();tick(34200);
assert.equal(controls.phase,'running');
assert(named('profec-glow').intensity>0);
camera.lookAt(-.66,.541,.234);camera.updateMatrixWorld(true);click();
tick(35000);
if(!reduced)assert(named('driver-panel-335').matrix.elements[13]<0);
tick(35900);assert(!named('driver-panel-335').visible);
camera.lookAt(-.70,.709,.218);camera.updateMatrixWorld(true);click();tick(37800);
assert.equal(cameraRig.getState(),'doorway');
assert.equal(controls.phase,'running');
if (reduced) assert(tip.position.equals(pipeRest));
else {
  assert(vapor.visible && vapor.material.uniforms.density.value > 0);
  assert(tip.position.distanceTo(pipeRest)>0 && tip.position.distanceTo(pipeRest)<.004);
  assert(tip.position.equals(named('Exhaust_bore').position));
}
assert(stereoOn && cluster.value>0 && climate.value>0 && spill.intensity>0);
assert(named('driver-courtesy').intensity>0 && named('dome-light').intensity>0);
assert.equal(hinge.rotation.y,1.10);
click();tick(39600);tick(40800);
assert.equal(controls.phase,'running');
window.dispatchEvent(Object.assign(new Event('keydown'),{key:'w'}));
tick(42800);assert(named('driver-panel-338').visible);
click(projected());tick(43200);assert.equal(controls.phase,'off');
assert(tip.position.equals(pipeRest));
tick(45200);
assert(!vapor?.visible);
console.log('PASS door, entry, key visibility, start, shutdown, re-entry and escape',aspect,reduced);
