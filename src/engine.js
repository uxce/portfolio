// Seconds after ignition. The recorded warm-up ends at 33.35s including the crank.
export const FAST_IDLE = 1680;
export const IDLE_RPM = 890;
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
const warmup = [[1,FAST_IDLE],[2,1550],[4,1520],[6,1430],[8,1440],[10,1345],
  [12,1290],[14,1190],[16,1150],[18,1090],[20,1050],[24,1005],[28,945],[30,935],[WARMUP,IDLE_RPM]];
function warmupRPM(t){
  for(let i=1;i<warmup.length;i++){
    const [a,x]=warmup[i-1], [b,y]=warmup[i];
    if(t<=b)return x+(y-x)*smooth(t,a,b);
  }
  return IDLE_RPM;
}
export function engineRPM(t){
  if(t<=0)return 0;
  const variation=14*Math.sin(2.54*t)+8*Math.sin(4.83*t+.4)
    +4*Math.sin(8.15*t)-11*Math.cos(.87*t);
  // Approximate firing frequencies measured in the new WAV, converted to RPM.
  const rpm=warmupRPM(t);
  return smooth(t,0,.86)**.54*rpm+smooth(t,1.35,2.8)*variation;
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
