import * as THREE from 'three';

export function createHood(car,reduced){
  const pivot=car.getObjectByName('Hood_hinge');
  const engine=car.getObjectByName('Engine_bay');
  if(!pivot || !engine)return null;
  // Conceal the engine during the initial wireframe and when the hood is closed.
  engine.visible=false;
  const lamp=new THREE.PointLight(0xfff4e5,0,1.9,2);
  lamp.position.set(.14,1.26,1.63);
  lamp.name='Service_light';car.add(lamp);
  const skin=new Set();
  pivot.traverse(o=>{if(o.isMesh)skin.add(o);});
  // Scrub the embedded clip in either direction. All geometry comes from car.glb.
  const clip=THREE.AnimationClip.findByName(car.animations,'Open_hood');
  const mixer=clip?new THREE.AnimationMixer(car):null;
  const action=mixer?.clipAction(clip);
  if(action){
    action.setLoop(THREE.LoopOnce,1);
    action.clampWhenFinished=true;
    action.play();
    action.paused=true;
  }
  let level=0,from=0,to=0,since=0,span=1;
  function update(now){
    if(level===to)return;
    const u=reduced?1:THREE.MathUtils.clamp((now-since)/span,0,1);
    level=u===1?to:THREE.MathUtils.lerp(from,to,u);
    if(action){
      action.time=clip.duration*level;
      mixer.update(0);
    }else{
      pivot.rotation.x=-1.10*THREE.MathUtils.smoothstep(level,0,1);
    }
    engine.visible=level>0;
    lamp.intensity=.43*THREE.MathUtils.smoothstep(level,0,1);
    car.updateMatrixWorld(true);
  }
  function move(open,now){
    if(Number(open)===to)return;
    update(now);
    from=level;to=Number(open);since=now;
    span=Math.max(1,(open?1230:900)*Math.abs(to-from));
    if(reduced)update(now);
  }
  return {move,update,hit:o=>skin.has(o),get level(){return level;}};
}
