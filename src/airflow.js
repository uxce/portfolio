// Sample-accurate consecutive blocks of independent white noise. The filter
// stays connected between blocks, so its output never resets at a boundary.
export function createAirflow(ctx,bus){
  const hp=ctx.createBiquadFilter(), lp=ctx.createBiquadFilter(), gain=ctx.createGain();
  hp.type='highpass';hp.frequency.value=155;hp.Q.value=.52;
  lp.type='lowpass';lp.frequency.value=1170;lp.Q.value=.57;
  gain.gain.value=0;
  hp.connect(lp).connect(gain).connect(bus);
  const queue=new Set();
  let end=0,target=0,level=0,retireAt=Infinity;
  function fill(){
    while(end<ctx.currentTime+4){
      const noise=ctx.createBuffer(1,3*24000,24000);
      const data=noise.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=2*Math.random()-1;
      const src=ctx.createBufferSource();
      src.buffer=noise;
      src.connect(hp);
      queue.add(src);
      src.onended=()=>{queue.delete(src);src.disconnect();};
      end=Math.max(end,ctx.currentTime);
      src.start(end);
      end+=noise.duration;
    }
  }
  function clear(){
    for(const src of queue)src.stop();
    queue.clear();end=0;
  }
  function update(speed,duck){
    const now=ctx.currentTime;
    const volume=[0,.0035,.006,.011,.018][speed]*duck;
    if(volume!==target){
      gain.gain.setTargetAtTime(volume,now,volume>target ? .27 : .14);
      target=volume;
      retireAt=volume?Infinity:now+1.1;
    }
    if(level!==speed){
      level=speed;
      lp.frequency.setTargetAtTime(760+speed*185,now,.25);
    }
    if(target)fill();
    else if(queue.size && now>retireAt)clear();
  }
  function mute(){
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setValueAtTime(0,ctx.currentTime);
    clear();target=0;
  }
  return {update,mute};
}
