import assert from 'node:assert/strict';
import {initMusicPlayer,playerState} from '../src/musicPlayer.js';

class Element extends EventTarget {
  style={};
  classList={toggle(){}};
  children=[];
  appendChild(el) { this.children.push(el); }
  emit(type) { this.dispatchEvent(new Event(type)); }
}
const nodes={}, requests=new Map(), media=[];
let id=0;
globalThis.document={
  getElementById:key=>nodes[key]??=new Element(),
  createElement:()=>new Element()
};
globalThis.requestAnimationFrame=fn=>{ requests.set(++id,fn); return id; };
globalThis.cancelAnimationFrame=key=>requests.delete(key);
function tick(now){
  const next=[...requests.values()];
  requests.clear();
  for (const fn of next) fn(now);
}
globalThis.Audio=class extends Element {
  paused=true;
  duration=160;
  currentTime=0;
  constructor(){ super(); media.push(this); }
  play(){ this.paused=false; this.emit('playing'); return Promise.resolve(); }
  pause(){ this.paused=true; this.emit('pause'); }
};
let connections=0;
globalThis.window={AudioContext:class {
  state='running';
  sampleRate=48000;
  createAnalyser(){
    return {
      frequencyBinCount:1024,disconnect(){},
      getByteFrequencyData(arr){arr.fill(0);arr[1]=255;arr[260]=127;}
    };
  }
  createMediaElementSource(){ connections++;return {connect(){}}; }
}};
const player=initMusicPlayer();
assert.equal(playerState.playing,false);
assert.equal(media[0].crossOrigin,'anonymous');
player.togglePlay();
assert.equal(playerState.playing,true);
assert.equal(playerState.title,'Hazardous Environments');
tick(0);
assert.equal(playerState.levels.length,28);
assert.equal(playerState.levels[0],1);
assert.equal(playerState.levels.filter(x=>x>0).length,2);
media[0].currentTime=40;
media[0].emit('timeupdate');
assert.equal(playerState.progress,.25);
player.nextTrack();
assert.equal(playerState.title,'Cartz');
assert.equal(playerState.playing,true);
assert.equal(connections,1);
player.prevTrack();
assert.equal(playerState.title,'Hazardous Environments');
player.togglePlay();
assert.equal(playerState.playing,false);
assert.equal(requests.size,0);
assert.ok(playerState.levels.every(x=>x===0));
player.prevTrack();
assert.equal(playerState.title,'BACKBONE');
assert.equal(playerState.playing,false);
player.togglePlay();
media[0].emit('ended');
assert.equal(playerState.title,'Hazardous Environments');
media[0].emit('waiting');
assert.equal(playerState.playing,false);
media[0].emit('playing');
assert.equal(playerState.playing,true);
media[0].emit('error');
assert.equal(media.length,2);
assert.ok(!media[1].crossOrigin);
assert.equal(media[0].src,media[1].src);
assert.equal(playerState.playing,true);
media[0].emit('pause');
tick(100);
assert.ok(playerState.levels.every(x=>x>0 && x<1));
player.togglePlay();
assert.equal(playerState.playing,false);
assert.equal(requests.size,0);
console.log('PASS stereo controls, audio bands, buffering, progress, auto-advance and plain media fallback');
