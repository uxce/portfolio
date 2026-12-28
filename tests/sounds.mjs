import assert from 'node:assert/strict';
import { PerspectiveCamera } from 'three';
import {readFile} from 'node:fs/promises';
import {LOOP_START} from '../src/effectsData.js';
import {createCabinSounds} from '../src/cabinSounds.js';
import {HOLD_MS} from '../src/ignitionCycle.js';
import {motorGain, WARMUP} from '../src/engine.js';

let ctx;
const started=[];
const panners=[];
const shapers=[];
const param=()=>({value:1,setTargetAtTime(v){this.value=v;},setValueAtTime(v){this.value=v;},cancelScheduledValues(){}});
class AudioContext {
  constructor(){ctx=this;}
  state='running';
  currentTime=0;
  createGain(){
    return {gain:param(),connect(next){return next;},disconnect(){}};
  }
  createBiquadFilter(){
    return {Q:param(),gain:param(),frequency:param(),connect(next){return next;}};
  }
  createStereoPanner(){
    const node={pan:param(),connect(next){this.output=next;return next;}};
    panners.push(node);
    return node;
  }
  createWaveShaper(){
    const node={connect(next){return next;}};
    shapers.push(node);
    return node;
  }
  createBuffer(_,length,rate){
    const pcm=new Float32Array(length);
    return {duration:length/rate,getChannelData(){return pcm;}};
  }
  createBufferSource(){
    return {
      playbackRate:param(),connect(out){this.out=out;return out;},disconnect(){},
      start(t,offset){this.when=t;this.offset=offset;started.push(this);},
      stop(){this.stopped=true;this.onended();}
    };
  }
}
globalThis.window={AudioContext};
const s=createCabinSounds();
s.unlock();
const requests = [];
globalThis.fetch = async path => {
  requests.push(path);
  return new Response(await readFile(new URL('../public'+path, import.meta.url)));
};
s.crank(0);
s.catchEngine(HOLD_MS);
s.update(HOLD_MS,0,false);
assert(!started.at(-1).loop);
await Promise.all([s.preloadEngine(),s.preloadEngine()]);
assert.deepEqual(requests.sort(),['/audio/chime.wav','/audio/motor.wav?v=s14-crank-3','/audio/rev.wav?v=s14-twin-disc-2']);
s.update(HOLD_MS+100,0,false);
assert.equal(HOLD_MS,1350);
assert.equal(LOOP_START,33.35);
assert.equal(started.at(-1).offset,HOLD_MS/1000+.1);
s.stop();
for(const name of ['chime','click','latch','close','tick','tock','motor','release']){
  assert(s.play(name),name);
  const v=started.at(-1);
  assert(v.buffer.getChannelData(0).some(x=>Math.abs(x)>.01),name);
  if(name==='chime')assert(v.when>.1);
  v.stop();
}
s.crank(0);
const first=started.at(-1);
s.abort(600);
assert(first.stopped);
s.crank(1500);
const engine=started.at(-1);
const crankLevel=engine.out.gain.value;
assert(engine.loop && engine.loopStart===LOOP_START && engine.offset===0);
assert(engine.loopStart>HOLD_MS/1000 && engine.buffer.duration-LOOP_START>6);
const pcm=engine.buffer.getChannelData(0);
assert(Math.abs(pcm.at(-1)-pcm[Math.round(pcm.length/engine.buffer.duration*LOOP_START)])<.035);
const caught=1500+HOLD_MS;
s.catchEngine(caught);
s.update(caught,0,false);
assert(engine===started.at(-1) && !engine.stopped);
const loud=engine.out.gain.value;
assert.equal(engine.buffer.duration,2466718/48000);
for(let second=1;second<=WARMUP;second++){
  s.update(caught+second*1000,0,false);
  assert.equal(engine.playbackRate.value,1);
}
const warm=engine.out.gain.value;
assert.equal(loud,crankLevel);
assert(loud>warm && loud< warm*1.3 && warm===motorGain(WARMUP));
assert.equal(engine.playbackRate.value,1);
s.update(caught+34000,0,true);
assert.equal(engine.out.gain.value,warm*.24);
s.update(caught+35000,2,false);
assert.equal(engine.out.gain.value,warm);
const [a,b]=started.slice(-2);
assert(!a.loop && !b.loop && a.buffer!==b.buffer);
assert.equal(a.when+a.buffer.duration,b.when);
assert.notDeepEqual(a.buffer.getChannelData(0).slice(0,12),b.buffer.getChannelData(0).slice(0,12));
ctx.currentTime=3.01;
s.update(caught+38010,2,false);
assert.equal(started.at(-1).when,b.when+b.buffer.duration);
s.mute(true);
assert(a.stopped && b.stopped && engine.stopped);
s.mute(false);
s.update(caught+39000,0,false);
const restored=started.at(-1);
assert.equal(restored.offset,LOOP_START);
assert(s.rev(caught+40000));
const pull=started.at(-1);
assert(!s.rev(caught+40100));
ctx.currentTime+=7.3;
assert(Math.abs(s.update(caught+47300,0,false)-7.3)<.001);
assert(pull.out.gain.value>.26 && restored.out.gain.value<.001);
ctx.currentTime+=10;
s.update(caught+57300,0,false);
assert.equal(restored.out.gain.value,warm);
assert(s.rev(caught+58000));
const lastRev=started.at(-1);
s.stop();
assert(lastRev.stopped);
assert(!s.rev(caught+59000));
assert(restored.stopped);
const camera = new PerspectiveCamera();
function listen(x,y,z){
  camera.position.set(x,y,z);
  ctx.currentTime += .2;
  s.update(70000,0,false,camera);
  return panners.map(node=>node.output.gain.value);
}
s.crank(68000);
s.catchEngine(69350);
assert.deepEqual(listen(-.36,.9,-.25),[0,0]);
assert.equal(shapers.length,1);
const {curve}=shapers[0];
assert.equal(curve[(curve.length-1)/2],0);
assert(curve.at(-1)<1 && curve.at(-1)===-curve[0]);
const [rear,front]=listen(.4,.65,-3);
assert(rear>front);
assert(listen(.4,.65,-7)[0]<rear);
const [back,hood]=listen(0,1,2);
assert(hood>back);
listen(2,1,-2);
assert(panners[0].pan.value<0);
assert.deepEqual(listen(-.36,.9,-.25),[0,0]);
s.stop();
console.log('PASS exterior engine direction, distance, hood, exhaust and cabin return');
console.log('PASS ignition, sustain boundary, warm-up, music ducking, fresh airflow blocks, visibility and shutdown');
