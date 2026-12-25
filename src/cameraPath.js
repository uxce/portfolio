import * as T from 'three';
export const ease=t=>t*t*(3-2*t);
const angle=p=>Math.atan2(p.x,p.z);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const radius=p=>Math.hypot(p.x,p.z);
const mix=T.MathUtils.lerp;

// Interpolate around the car, retaining the framing at both ends. A straight
// chord between opposing camera angles would pass through the cabin.
export function orbitPath(a,b){
  const start=angle(a),delta=wrap(angle(b)-start);
  const r0=radius(a),r1=radius(b);
  return {
    turn:Math.abs(delta),
    at(out,t){
      const theta=start+delta*t;
      const x=Math.sin(theta),z=Math.cos(theta);
      const r=mix(r0,r1,t);
      // Allow the overhead and engine close-ups to come in at the ends.
      const clearance=Math.sin(Math.PI*t)*Math.min(1,Math.abs(delta)*1.2);
      const safe=r+Math.max(0,3.36-r)*clearance;
      const d=Math.min(safe,Math.max(x>0?3.5:4.8,Math.sign(x)*mix(a.x,b.x,t))/Math.abs(x||1e-8),Math.max(z>0?4.8:7,Math.sign(z)*a.z*(1-t))/Math.abs(z||1e-8));
      return out.set(x*d,mix(a.y,b.y,t),z*d);
    }
  };
}
