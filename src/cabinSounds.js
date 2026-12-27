import { samples, LOOP_START } from './effectsData.js';
import { motorGain, motorRate, ENGAGE_MS, revMix, REV_SECONDS } from './engine.js';
import { createAirflow } from './airflow.js';

export function createCabinSounds() {
  let ctx,bus,air,failed=false,hidden=false,crankAt=null,caught=null,motor=null;
  const buffers=new Map(),voices=new Set();
  const AudioAPI=window.AudioContext||window.webkitAudioContext;
  const recordings = new Map();
  let loading;
  function preloadEngine() {
    loading ??= Promise.all(['motor', 'rev', 'chime'].map(async name => {
      try {
        const response = await fetch('/audio/' + name + '.wav');
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const wav = new DataView(await response.arrayBuffer());
        if (wav.byteLength <= 44 || wav.getUint32(0) !== 0x52494646 ||
            wav.getUint32(40, true) !== wav.byteLength - 44 ||
            wav.getUint32(20, true) !== 65537 || wav.getUint16(34, true) !== 16 ||
            ![24000, 44100].includes(wav.getUint32(24, true))) {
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
  function play(name,volume=.5,resume=false){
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
      src.connect(gain).connect(bus);
      gain.gain.value=resume?0:volume;
      voice.set=(v,seconds=.15)=>gain.gain.setTargetAtTime(v,ctx.currentTime,seconds);
      voice.pitch=r=>src.playbackRate.setTargetAtTime(r,ctx.currentTime,.09);
      voice.stop=seconds=>{
        voice.set(0,seconds);
        src.stop(ctx.currentTime+seconds*6);
      };
      src.onended=()=>{src.disconnect();gain.disconnect();done();};
      const when=ctx.currentTime+(name==='chime' ? .18 : 0);
      src.start(when,resume?LOOP_START:0);
      if(resume)voice.set(volume,.14);
    }else if(typeof Audio!=='undefined'){
      const media=new Audio(samples[name] ? 'data:audio/wav;base64,'+samples[name] : '/audio/'+name+'.wav');
      media.volume=volume;
      media.preservesPitch=false;
      if(resume)media.currentTime=LOOP_START;
      voice.set=v=>{media.volume=v;};
      voice.pitch=r=>{media.playbackRate=r;};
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
      motor.pitch(.40);
      play('click',.15);
    }
    cut(['motor'],caught===null ? .018 : .135);
    caught=crankAt=null;
    cut(['chime','release']);
    air?.update(0,1);
  }
  function update(now,fan,music){
    if(hidden)return 0;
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
      if(!motor)motor=play('motor',target,true);
      if(motor && motor.volume!==target){
        motor.volume=target;
        motor.set(target,pull ? .028 : .2);
      }
      if(motor && age>1.38 && (motor.lastPitch===undefined || now-motor.lastPitch>=45)){
        motor.pitch(motorRate(age));
        motor.lastPitch=now;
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
