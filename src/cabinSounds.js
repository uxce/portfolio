import { samples, LOOP_START, soundURL } from './effectsData.js';
import { motorGain, ENGAGE_MS, revMix, REV_SECONDS } from './engine.js';
import { HOLD_MS } from './ignitionCycle.js';
import { createAirflow } from './airflow.js';
import { Vector3, MathUtils } from 'three';
import { tailpipe } from './exhaust.js';

// Keep the original mono mix inside. Outside, blend two perspectives on the
// same sample clock so the starter, warm-up, idle and rev never drift apart.
function engineMix(ctx, bus) {
  const input = ctx.createGain(), dry = ctx.createGain();
  input.connect(dry).connect(bus);
  // Only the exterior paths get extra presence and drive. Keep the direct
  // cabin feed, music and dashboard sounds out of the saturation stage.
  const presence = ctx.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = 2100;
  presence.Q.value = .72;
  presence.gain.value = 3.5;
  input.connect(presence);
  const exterior = ctx.createGain();
  exterior.gain.value = 1.4;
  const drive = ctx.createWaveShaper();
  drive.curve = Float32Array.from({length: 4097}, (_, i) => {
    const x = i / 2048 - 1;
    return .72 * Math.tanh(x / .72);
  });
  exterior.connect(drive).connect(bus);
  const hood = new Vector3(0, .65, 1.45);
  const right = new Vector3(), direction = new Vector3();
  function emitter(type, hz, boost) {
    const eq = ctx.createBiquadFilter(), pan = ctx.createStereoPanner(), level = ctx.createGain();
    eq.type = type;
    eq.frequency.value = hz;
    eq.gain.value = boost;
    level.gain.value = 0;
    presence.connect(eq).connect(pan).connect(level).connect(exterior);
    return (source, listener, gain) => {
      direction.subVectors(source, listener).normalize();
      pan.pan.setTargetAtTime(.78 * direction.dot(right), ctx.currentTime, .075);
      level.gain.setTargetAtTime(gain, ctx.currentTime, .085);
    };
  }
  const rear = emitter('lowshelf', 240, 5);
  const front = emitter('highshelf', 1100, 5);
  let last = -1;
  function update(camera) {
    if (ctx.currentTime - last < .03) return;
    last = ctx.currentTime;
    const p = camera.position;
    const outside = MathUtils.smoothstep(Math.max(Math.abs(p.x), Math.abs(p.z) * .85, p.y - .55), .55, 1.02);
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    const distanceGain = source => 1 / (1 + .27 * Math.max(0, p.distanceTo(source) - .8));
    dry.gain.setTargetAtTime(1 - outside, ctx.currentTime, .085);
    rear(tailpipe, p, outside * 1.13 * distanceGain(tailpipe));
    front(hood, p, outside * .95 * distanceGain(hood));
  }
  return { input, update };
}

export function createCabinSounds() {
  let mix;
  let ctx,bus,air,failed=false,hidden=false,crankAt=null,caught=null,motor=null;
  const buffers=new Map(),voices=new Set();
  const AudioAPI=window.AudioContext||window.webkitAudioContext;
  const recordings = new Map();
  let loading;
  function preloadEngine() {
    loading ??= Promise.all(['motor', 'rev', 'chime'].map(async name => {
      try {
        const response = await fetch(soundURL(name));
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const wav = new DataView(await response.arrayBuffer());
        if (wav.byteLength <= 44 || wav.getUint32(0) !== 0x52494646 ||
            wav.getUint32(40, true) !== wav.byteLength - 44 ||
            wav.getUint32(20, true) !== 65537 || wav.getUint16(34, true) !== 16 ||
            ![24000, 44100, 48000].includes(wav.getUint32(24, true))) {
          throw new Error('Expected mono PCM WAV');
        }
        recordings.set(name, wav);
      } catch (err) {
        console.warn('Cabin recording unavailable', name, err);
      }
    }));
    return loading;
  }
  function unlock(){
    if(!AudioAPI || failed)return;
    try {
      if(!ctx){
        ctx=new AudioAPI();
        bus=ctx.createGain();
        bus.connect(ctx.destination);
        const silent=ctx.createBufferSource();
        silent.buffer=ctx.createBuffer(1,1,24000);
        silent.connect(bus);silent.start();
      }
      if(ctx.state!=='running')ctx.resume().catch(err=>{failed=true;console.warn('Cabin audio resume',err);});
    }catch(err){failed=true;console.warn('Using media element for cabin audio',err);}
  }
  function buffer(name){
    if(!buffers.has(name)){
      const wav = recordings.get(name) ??
        new DataView(Uint8Array.from(atob(samples[name]), c => c.charCodeAt(0)).buffer);
      const rate = wav.getUint32(24, true);
      const audio = ctx.createBuffer(1, (wav.byteLength - 44) / 2, rate);
      const data = audio.getChannelData(0);
      for (let j = 0; j < data.length; j++) data[j] = wav.getInt16(44 + j * 2, true) / 32768;
      buffers.set(name,audio);
    }
    return buffers.get(name);
  }
  // One source plays the key movement, starter engagement, firing and fast idle.
  // Only the sustained region repeats. Restoring a hidden tab skips the starter.
  function play(name,volume=.5,offset=0){
    if(hidden || (!samples[name] && !recordings.has(name)))return;
    const isMotor=name==='motor',voice={name,volume};
    function done(){
      voices.delete(voice);
      if(voice===motor)motor=null;
    }
    if(ctx && !failed && ctx.state!=='closed'){
      const src=ctx.createBufferSource(),gain=ctx.createGain();
      src.buffer=buffer(name);
      if(isMotor){
        src.loop=true;src.loopStart=LOOP_START;src.loopEnd=src.buffer.duration;
      }
      if ((isMotor || name === 'rev') && ctx.createStereoPanner && ctx.createBiquadFilter) {
        mix ??= engineMix(ctx, bus);
        src.connect(gain).connect(mix.input);
      } else src.connect(gain).connect(bus);
      gain.gain.value=offset?0:volume;
      voice.set=(v,seconds=.15)=>gain.gain.setTargetAtTime(v,ctx.currentTime,seconds);
      voice.stop=seconds=>{
        voice.set(0,seconds);
        src.stop(ctx.currentTime+seconds*6);
      };
      src.onended=()=>{src.disconnect();gain.disconnect();done();};
      const when=ctx.currentTime+(name==='chime' ? .18 : 0);
      src.start(when,offset);
      if(offset)voice.set(volume,.14);
    }else if(typeof Audio!=='undefined'){
      const media=new Audio(samples[name] ? 'data:audio/wav;base64,'+samples[name] : soundURL(name));
      media.volume=volume;
      if(offset)media.currentTime=offset;
      voice.set=v=>{media.volume=v;};
      voice.stop=()=>{media.pause();media.onended=null;done();};
      media.onended=()=>{
        if(isMotor && !voice.stopping){
          media.currentTime=LOOP_START;
          media.play().catch(done);
        }else done();
      };
      media.play().catch(err=>{done();console.warn('Cabin audio unavailable',name,err);});
    }else return;
    voices.add(voice);
    return voice;
  }
  function cut(names,seconds=.012){
    for(const v of voices)if(names.includes(v.name)&&!v.stopping){
      v.stopping=true;v.stop(seconds);
    }
    if(names.includes('motor'))motor=null;
  }
  function crank(now=performance.now()){
    cut(['chime','release','motor']);
    caught=null;crankAt=now;
    motor=play('motor',motorGain(0));
  }
  function abort(now=performance.now()){
    const elapsed=now-crankAt;
    crankAt=null;
    cut(['motor'],.017);
    if(elapsed>ENGAGE_MS)play('release',Math.min(.335,.11+(elapsed-ENGAGE_MS)/1450));
    else play('click',.12);
  }
  let pull=null;
  function rev(now=performance.now()){
    if(hidden || caught===null || now-caught<1400 || pull)return false;
    unlock();
    const voice=play('rev',0);
    if(!voice)return false;
    pull={voice,now,clock:ctx&&!failed?ctx.currentTime:null};
    return true;
  }
  function stop(){
    cut(['rev'],.045);pull=null;
    if(caught!==null && motor){
      play('click',.15);
    }
    cut(['motor'],caught===null ? .018 : .135);
    caught=crankAt=null;
    cut(['chime','release']);
    air?.update(0,1);
  }
  function update(now,fan,music,camera){
    if(hidden)return 0;
    if (camera && (caught !== null || crankAt !== null)) mix?.update(camera);
    let elapsed=0;
    const duck=music ? .24 : 1;
    if(caught!==null){
      const age=Math.max(0,(now-caught)/1000);
      if(pull){
        elapsed=pull.clock===null?(now-pull.now)/1000:ctx.currentTime-pull.clock;
        if(elapsed>=REV_SECONDS){pull=null;elapsed=0;}
      }
      const angle=revMix(elapsed)*Math.PI/2;
      const level=motorGain(age)*duck;
      if(pull)pull.voice.set(level*Math.sin(angle),.028);
      const target=level*Math.cos(angle);
      // Late downloads and hidden tabs rejoin the recorded warm-up without replaying the crank.
      if(!motor)motor=play('motor',target,Math.min(LOOP_START,HOLD_MS/1000+age));
      if(motor && motor.volume!==target){
        motor.volume=target;
        motor.set(target,pull ? .028 : .2);
      }
    }
    if(fan && !air && !failed && ctx?.createBiquadFilter)air=createAirflow(ctx,bus);
    air?.update(fan,duck);
    return elapsed;
  }
  function mute(value){
    hidden=value;
    if(value){pull=null;cut([...voices].map(v=>v.name));air?.mute();}
  }
  return {preloadEngine,rev,play,unlock,stop,update,mute,crank,abort,
    catchEngine(now){crankAt=null;caught=now;}
  };
}
