// The running section of the recording has a 42 Hz firing pulse (four cylinders).
export const FAST_IDLE = 1260;
export const IDLE_RPM = 850;
export const WARMUP = 32;
export const ENGAGE_MS = 215;
function smooth(t,lo,hi){
  const x=Math.min(1,Math.max(0,(t-lo)/(hi-lo)));
  return x*x*(3-2*x);
}
// Hold the initial flare, settle off fast idle, then relax over a longer tail.
export function coldFraction(t){
  const elapsed=Math.max(0,t-1.38);
  return Math.exp(-elapsed/12)*(1-smooth(t,21,WARMUP));
}
export function engineRPM(t){
  if(t<=0)return 0;
  const variation=14*Math.sin(2.54*t)+8*Math.sin(4.83*t+.4)
    +4*Math.sin(8.15*t)-11*Math.cos(.87*t);
  const rpm=IDLE_RPM+(FAST_IDLE-IDLE_RPM)*coldFraction(t);
  // Follow the original rise in pitch. Modulation begins in the sustain section.
  return smooth(t,0,.86)**.54*rpm+smooth(t,1.35,2.8)*variation;
}
// The idle is a real recording, so it stays close to its recorded speed.
export function motorRate(t){
  return 1+smooth(t,1.65,4)*(.075*coldFraction(t)-.025);
}
export function motorGain(t){
  return .28+.075*coldFraction(t);
}

// Seconds from the second pull, with approximate RPM inferred from firing pitch.
export const REV_SECONDS=17.2;
const curve=[[0,950],[.65,1200],[1.14,2300],[1.65,2540],[2.15,2820],[2.65,3120],[3.15,3360],[3.65,3660],[4.15,3960],[4.65,4530],[5.15,4890],[5.65,5460],[6.15,6060],[6.65,6740],[7.15,7380],[7.3,7450],[7.65,7180],[8.15,6900],[9.15,6060],[10.15,5280],[11.15,4500],[12.15,4020],[13.15,3780],[14.15,3360],[15.15,2940],[15.7,2700],[16.2,2070],[16.77,1230],[17.2,850]];
export function revMix(t){
  return smooth(t,0,.77)*(1-smooth(t,15.75,17.06));
}
export function revRPM(t){
  for(let i=1;i<curve.length;i++){
    const [b,y]=curve[i], [a,x]=curve[i-1];
    if(t<=b)return x+(y-x)*Math.max(0,(t-a)/(b-a));
  }
  return IDLE_RPM;
}
