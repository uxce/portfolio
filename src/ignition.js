import * as THREE from 'three';

const slot = new THREE.Vector3(-.4673,.621,.46694);
const axis = new THREE.Vector3(-.4186,.0317,-.9076).normalize();
const head = slot.clone().addScaledVector(axis,.055);
const tagCenter = head.clone().add(new THREE.Vector3(0,-.054,-.004));

export function fitKey(car, reduced) {
  const key = new THREE.Group();
  key.position.copy(slot);
  key.name='ignition-key';
  car.add(key);
  car.updateMatrixWorld(true);
  // The key grip and the lock barrel share Object_132. Rotate only the grip.
  const base=car.getObjectByName('Object_132');
  if (base?.geometry.index?.count===340*3) {
    const geo=base.geometry;
    const gripGeo=geo.clone();
    gripGeo.setIndex(new THREE.BufferAttribute(geo.index.array.slice(144*3),1));
    base.geometry=geo.clone();
    base.geometry.setIndex(new THREE.BufferAttribute(geo.index.array.slice(0,144*3),1));
    gripGeo.applyMatrix4(key.matrixWorld.clone().invert().multiply(base.matrixWorld));
    const grip=new THREE.Mesh(gripGeo,new THREE.MeshStandardMaterial({
      color:0x313c4a,roughness:.46,metalness:.18,emissive:0x101922
    }));
    grip.name='ignition-grip';
    key.add(grip);
  }
  const metal=new THREE.MeshStandardMaterial({color:0xc2d6ea,metalness:.35,roughness:.28,emissive:0x253342});
  const edge=new THREE.MeshBasicMaterial({color:0x7ce7ff,toneMapped:false});
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.0215,.0016,8,48),edge);
  ring.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),axis);
  ring.position.copy(slot).addScaledVector(axis,.0025);
  ring.name='ignition-ring';
  car.add(ring);

  // The split ring turns in its eyelet. Gravity keeps the stitched tag hanging.
  const tag=new THREE.Group();
  tag.name='key-ring';
  tag.position.copy(head);
  car.add(tag);
  const loop=new THREE.Mesh(new THREE.TorusGeometry(.013,.0016,8,36),metal);
  loop.position.y=-.009;
  tag.add(loop);
  const outline=new THREE.Shape();
  outline.moveTo(-.009,-.015);
  outline.lineTo(.009,-.015);outline.lineTo(.014,-.022);
  outline.lineTo(.014,-.078);outline.quadraticCurveTo(.014,-.084,.008,-.084);
  outline.lineTo(-.008,-.084);outline.quadraticCurveTo(-.014,-.084,-.014,-.078);
  outline.lineTo(-.014,-.022);outline.closePath();
  const hole=new THREE.Path();
  hole.absarc(0,-.021,.003,0,2*Math.PI,true);
  outline.holes.push(hole);
  const leather=new THREE.Mesh(new THREE.ExtrudeGeometry(outline,{depth:.003,bevelThickness:.0008,
    bevelSize:.00075,bevelSegments:2}),new THREE.MeshStandardMaterial({color:0x182734,roughness:.74,emissive:0x071220}));
  leather.name='key-tag';
  tag.add(leather);
  const stripe=new THREE.BoxGeometry(.002,.048,.0008);
  for(const x of [-.011,.011]){
    const thread=new THREE.Mesh(stripe,edge);
    thread.position.set(x,-.054,-.001);tag.add(thread);
  }
  // Inlaid three slashes on the face of the leather fob.
  for(let i=-1;i<=1;i++){
    const mark=new THREE.Mesh(new THREE.BoxGeometry(.014,.003,.001),i===0?edge:metal);
    mark.position.set(0,-.054+i*.007,-.001);mark.rotation.z=.33;tag.add(mark);
  }
  const near=new THREE.Sphere(head,.039);
  const low=new THREE.Sphere(tagCenter,.036);
  const atSlot=new THREE.Sphere(slot,.032);
  const pointsAt = ray=> ray.intersectsSphere(near)||ray.intersectsSphere(low)||ray.intersectsSphere(atSlot);
  let since=-Infinity,angle=0,initial=0,target=0;
  function turn(state,now){
    initial=angle; since=now;
    target={off:0,accessory:-.58,cranking:-1.27,running:-.77}[state];
    edge.color.setHex(state==='off'?0x85eaff:state==='cranking'?0x286582:0x48a7bd);
    update(now);
  }
  function update(now){
    const s=reduced?10:(now-since)/1000;
    if(s>4 && angle===target && tag.rotation.z===0)return;
    angle=s>=.19?target:THREE.MathUtils.lerp(initial,target,THREE.MathUtils.smoothstep(s,0,.19));
    key.quaternion.setFromAxisAngle(axis,angle);
    tag.rotation.z=s>=4?0:Math.sin(s*14)*Math.exp(-1.85*s)*.29;
  }
  return {turn,update,pointsAt};
}
