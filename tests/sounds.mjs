import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {LOOP_START} from '../src/effectsData.js';
import {createCabinSounds} from '../src/cabinSounds.js';
import {HOLD_MS} from '../src/ignitionCycle.js';
import {motorGain, WARMUP, engineRPM} from '../src/engine.js';

let ctx;
const started=[];
const param=()=>({value:1,setTargetAtTime(v){this.value=v;},setValueAtTime(v){this.value=v;},cancelScheduledValues(){}});
class AudioContext {
  constructor(){ctx=this;}
  state='running';
  currentTime=0;
  createGain(){
    return {gain:param(),connect(next){return next;},disconnect(){}};
  }
  createBiquadFilter(){
    return {Q:param(),frequency:param(),connect(next){return next;}};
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
assert.deepEqual(requests.sort(),['/audio/chime.wav','/audio/motor.wav','/audio/rev.wav']);
s.update(HOLD_MS+100,0,false);
assert.equal(started.at(-1).offset,LOOP_START);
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
s.update(caught+WARMUP*1000,0,false);
const warm=engine.out.gain.value;
assert.equal(loud,crankLevel);
assert(loud>warm && loud< warm*1.3 && warm===motorGain(WARMUP));
assert(Math.abs(engine.playbackRate.value-.975)<.001);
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
console.log('PASS ignition, sustain boundary, warm-up, music ducking, fresh airflow blocks, visibility and shutdown');
