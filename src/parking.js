import * as T from 'three';

// The controls, doors and cabin cameras share S14 coordinates. Place the bay
// relative to that frame so all the small interior hit targets stay calibrated.
export const s14ToBay = new T.Matrix4().makeRotationY(-23*Math.PI/180).setPosition(-.18,0,.06);
export const bayToS14 = s14ToBay.clone().invert();
export const rearCar = {x:.72, z:-5.22, yaw:71*Math.PI/180};
const c=Math.cos(rearCar.yaw),s=Math.sin(rearCar.yaw);
export function parkedAt(x,z){
  const X=x-rearCar.x,Z=z-rearCar.z;
  return Math.abs(X*c-Z*s)<1.08 && Math.abs(X*s+Z*c)<2.46;
}
const v=new T.Vector3();
export function inS14(x,z){
  v.set(x,0,z).applyMatrix4(bayToS14);
  return Math.abs(v.x)<1.14 && v.z> -2.48 && v.z<2.56;
}
// Keep free orbit on the near side of both the shutter and the parked coupe.
export function limitOrbit(p){
  v.copy(p).applyMatrix4(s14ToBay);
  if(v.z>4.83)v.z=4.83;
  if(v.x< -4.8)v.x=-4.8;
  if(v.z< -2.6)v.z=-2.6;
  const right=3.36+2*T.MathUtils.smoothstep(v.z,-1.1,1.1);
  v.x=Math.min(v.x,right);
  p.copy(v).applyMatrix4(bayToS14);
}
