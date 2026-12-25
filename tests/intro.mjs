import assert from 'node:assert/strict';
import * as T from 'three';
import {createHeroLoop,HERO_SHOTS} from '../src/heroLoop.js';
let now=3100;
globalThis.performance={now:()=>now};
globalThis.document={getElementById:()=>null};
globalThis.window={matchMedia:()=>({matches:false})};
const camera=new T.PerspectiveCamera(45,16/9,.1,1000);
camera.position.copy(HERO_SHOTS[0].startPos);
camera.lookAt(HERO_SHOTS[0].startTarget);
const loop=createHeroLoop(camera);
const pose=camera.quaternion.clone();
loop.start();
assert.equal(camera.fov,45);
assert(camera.quaternion.angleTo(pose)<1e-6);
assert(camera.position.equals(HERO_SHOTS[0].startPos));
for(let f=0;f<100;f++){
  const prev=camera.fov;
  now+=1000/60;
  loop.update();
  assert(Math.abs(camera.fov-prev)<.06);
}
assert.equal(camera.fov,42);
console.log('PASS continuous intro framing, lens and roll');
let previous=camera.position.clone();
let cuts=0;
const cycleMs=HERO_SHOTS.reduce((total,s)=>total+s.duration,0);
for(let i=0;i<Math.ceil(cycleMs*60/1000);i++){
  now+=1000/60;
  loop.update();
  if(camera.position.distanceTo(previous)>.14){
    cuts++;
    assert(camera.position.equals(HERO_SHOTS[cuts%HERO_SHOTS.length].startPos));
  }
  previous.copy(camera.position);
}
assert.equal(cuts,HERO_SHOTS.length);
console.log('PASS',cuts,'cinematic cuts and smooth motion within shots');
