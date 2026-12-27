import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {walkStep,garageFloor} from '../src/walk.js';import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';import fs from 'fs';
globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:512,height:512});
const b=fs.readFileSync(process.argv[2]);const m=(await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;
import {bayToS14,s14ToBay,rearCar} from '../src/parking.js';
import {Group} from 'three';
import assert from 'node:assert/strict';
m.position.y=.013;
const garage=new Group();
garage.add(m);
garage.applyMatrix4(bayToS14);
garage.updateMatrixWorld(true);
let parked = false;
const floor=garageFloor([m],s14ToBay,() => parked);
assert.equal(floor(rearCar.x,rearCar.z,0),0);
parked = true;
assert.equal(floor(rearCar.x,rearCar.z,0),null);
assert.equal(floor(-.18,.06,0),null);
for(let x=-2.4;x<3.8;x+=.05)assert.equal(floor(x,-3,0),0);
for(let z=-3;z<.1;z+=.05)assert.equal(floor(3.24,z,0),0);
for(let x=3.24;x<5.4;x+=.05)assert.equal(floor(x,.1,0),0);
let count=0;
for(const fps of [12,20,30,60,120])for(const slope of [-.8,-.25,0,.25,.8])for(const x of [4.8,4.86,4.94,5.35,5.93,5.99]){
 const p={x,y:1.62,z:-.43};
 for(const dir of [-1,1]){
  const step=dir*1.65/fps/Math.hypot(1,slope);
  for(let j=0;j<fps*7 && (dir<0?p.z> -5.9:p.z< -.35);j++){
    walkStep(floor,p,Math.abs(step)*slope,step);
  }
  if(dir<0?p.z> -5.9||p.y<3.84:p.z< -.35||p.y>1.63)throw Error(JSON.stringify({p,x,fps,slope,dir}));
  count++;
 }
}
console.log('PASS',count,'stair crossings');

// Check both the line to the S14 and the near plane against the garage
// at regular intervals. The camera paths are straight within each cut.
import {HERO_SHOTS} from '../src/heroLoop.js';
import {Raycaster,PerspectiveCamera} from 'three';
const ray=new Raycaster(),camera=new PerspectiveCamera(45,16/9,.1,100);
for(const [index,shot] of HERO_SHOTS.entries()){
  for(let j=0;j<=8;j++){
    const t=j/8,eye=shot.startPos.clone().lerp(shot.endPos,t),aim=shot.startTarget.clone().lerp(shot.endTarget,t);
    camera.fov=shot.fov;camera.updateProjectionMatrix();
    camera.position.copy(eye);camera.lookAt(aim);camera.updateMatrixWorld();
    for(const x of [-.8,0,.8]){
      ray.setFromCamera({x,y:0},camera);
      ray.far=x===0?eye.distanceTo(aim)-.6:.38;
      const hit=ray.intersectObject(m,true)[0];
      assert(!hit,'shot '+index+' frame '+j+' x='+x+' blocked at '+hit?.distance+' by '+hit?.object.name);
    }
  }
}
console.log('PASS garage camera clearance');
