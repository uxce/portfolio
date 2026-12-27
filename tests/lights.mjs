import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createCarInteraction } from '../src/carInteraction.js';
import { createRoofLights } from '../src/roofLights.js';
import { interiorCamPos } from '../src/positions.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';

globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({width:512,height:512});
const file = fs.readFileSync(process.argv[2]);
const parse = async () => (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(
  file.buffer.slice(file.byteOffset,file.byteOffset + file.byteLength),'')).scene;
const car = await parse();
const named = name => car.getObjectByName(name);
const before = named('Object_141').geometry.index.count + named('Object_186').geometry.index.count;
const camera = new THREE.PerspectiveCamera(45,16/9,0.1,1000);
camera.position.copy(interiorCamPos);
const canvas = new EventTarget();
canvas.style = {};
canvas.getBoundingClientRect = () => ({top:0,left:0,width:1280,height:720});
globalThis.window = new EventTarget();
window.matchMedia = () => ({matches:false});
assert(!fs.readFileSync(new URL('../index.html',import.meta.url),'utf8').includes('domeToggle'));
let state = 'exterior', transition, screenOpens = 0, music = 0;
const cameraRig = {
  getState: () => state, onTransitionStart: cb => {transition = cb;},
  beginTransition: (pos,target,to) => {assert.equal(to,'screen');screenOpens++;},
};
const controls = createCarInteraction({camera,cameraRig,renderer:{domElement:canvas},
  musicPlayer:{ togglePlay:()=>music++ }});
controls.setCarModel(car);
const dome = named('dome-light'), reading = named('map-light'), slider = named('dome-switch');
const lens = named('dome-lens');
assert(dome.isSpotLight && dome.position.y > 1.1 && dome.position.y - dome.distance > 0.14);
assert(reading.isSpotLight && reading.position.y > 1.07);
assert.equal(dome.intensity + reading.intensity,0);
assert.equal(before,named('driver-panel-141').geometry.index.count + named('Object_141').geometry.index.count + named('Object_186').geometry.index.count +
  [slider,lens,named('map-lens')].reduce((a,b)=>a+b.geometry.attributes.position.count,0));
const fire = (type,x=640,y=360) => canvas.dispatchEvent(Object.assign(new Event(type),{clientX:x,clientY:y,pointerType:'mouse',buttons:0}));
function click(point, drag=0) {
  camera.lookAt(point);
  camera.updateMatrixWorld(true);
  fire('pointermove');
  fire('pointerdown',640+drag);
  fire('click');
  settle();
}
function settle(){
  controls.update(performance.now()+400);
  car.updateMatrixWorld(true);
}
function go(next){transition(next,state);state=next;}
go('interior');
click(slider.position,40);
assert.equal(dome.intensity,0);
click(slider.position);
assert.equal(canvas.style.cursor,'pointer');
assert(dome.intensity>0 && slider.position.x>0 && lens.material.emissiveIntensity>0);
click(slider.position);
assert.equal(dome.intensity,0);
assert.equal(slider.position.x,0);
click(lens.position);
assert(dome.intensity>0 && reading.intensity===0);
click(lens.position);
assert.equal(dome.intensity,0);
click(named('map-lens').position);
assert(reading.intensity>0 && dome.intensity===0);
click(named('map-lens').position);
assert.equal(reading.intensity,0);
click(new THREE.Vector3(0,1.11,-.17));
assert.equal(canvas.style.cursor,'');
assert.equal(dome.intensity + reading.intensity,0);
click(lens.position);
assert(dome.intensity>0);
click(new THREE.Vector3(0,.529,.506));
assert.equal(screenOpens,1);
const radio = new THREE.Box3().setFromObject(named('Object_317'),true).getCenter(new THREE.Vector3());
click(radio);assert.equal(music,0);
click(new THREE.Vector3(-.49,.57,.415));
click(radio);
assert.equal(music,1);
go('screen');
go('interior');
assert(dome.intensity>0);
go('exterior');
settle();
assert(dome.intensity>0);
const secondary=await parse(), instant=createRoofLights(secondary,true);
instant.toggle('dome');
assert(secondary.getObjectByName('dome-light').intensity>0);
instant.toggle('dome');
assert.equal(secondary.getObjectByName('dome-light').intensity,0);
console.log('PASS: slider, lenses, physical controls, drags, stereo, view changes and reduced motion.');
