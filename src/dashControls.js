import * as THREE from 'three';

// Adjacent relay strikes are about 343 ms apart in the cabin recording.
// Use a single clock for the lamps, cluster arrows and recorded contacts.
const HALF_FLASH_MS=343;

// Coordinates on the original faceplate, including a small touch margin.
export function controlAt(p){
  if(p.z<.475||p.z>.523)return;
  const {x,y}=p;
  if(y>=.601 && y<=.634 && Math.abs(x+.0215)<.021)return 'hazard';
  if(y<.638||y>.697||Math.abs(x)>.091)return;
  if(x<-.032)return y>.663?(x<-.062?'auto':'off'):(x<-.056?'defrost':'recirc');
  if(x>.038)return y>.664?'mode':x>.065?'ac':'fan';
  if(x>.011)return 'fan';
  if(x<.001)return y>.67?'warmer':'cooler';
  return 'mode';
}

export function createDashControls(car,sound){
  const get=id=>car.getObjectByName('Object_'+id);
  const settings={temp:18,fan:2,auto:true,ac:true,mode:0,recirc:false};
  const lamps=[];
  const rear=car.getObjectByName('OEM_indicator');
  const front=car.getObjectByName('Vertex_signal');
  const signals=rear?[get(302),front,rear]:[302,287,290,266,269,272].map(get);
  for(const o of signals){
    if(!o?.material?.emissive)continue;
    o.material=o.material.clone();
    lamps.push([o.material,o.material.emissive.clone(),o.material.emissiveIntensity]);
  }
  // Place small, independent arrows just in front of the printed dial faces.
  const arrows=[];
  for(const side of [-1,1]){
    const shape=new THREE.Shape([[.009,0],[.001,.006],[.001,.0025],[-.008,.0025],
      [-.008,-.0025],[.001,-.0025],[.001,-.006]].map(([x,y])=>new THREE.Vector2(side*x,y)));
    const arrow=new THREE.Mesh(new THREE.ShapeGeometry(shape),new THREE.MeshBasicMaterial({
      color:0x60ff96,side:THREE.DoubleSide,toneMapped:false}));
    arrow.name='hazard-arrow-'+side;
    arrow.position.set(-.354+side*.052,.754,.632);
    arrow.rotation.x=.366;arrow.visible=false;
    arrows.push(arrow);car.add(arrow);
  }
  let enabled=false, since=0,lit=false, lastHint='', tap=0;
  function flash(on){
    if(lit===on)return;
    lit=on;
    for(const [mat,base,intensity] of lamps){
      if(on)mat.emissive.setHex(0xff6304);
      else mat.emissive.copy(base);
      mat.emissiveIntensity=on?2.2:intensity;
    }
    for(const arrow of arrows)arrow.visible=on;
    const uniforms=get(323)?.material.uniforms;
    if(uniforms?.blink)uniforms.blink.value=Number(on);
    // The off switch already has its own mechanical release.
    if(enabled) sound.play(on?'tick':'tock',.135);
  }
  function press(action,powered,now){
    if(action==='hazard'){
      enabled=!enabled;since=now;
      sound.play(enabled?'hazardOn':'hazardOff',enabled ? .32 : .255);
      flash(enabled);
      return enabled?'Hazards on':'Hazards off';
    }
    // The physical buttons still move with the key out.
    sound.play('tap'+tap,.245);
    tap=(tap+1)%5;
    if(!powered)return 'Turn the key for climate control';
    const s=settings;
    switch(action){
      case 'auto': Object.assign(s,{auto:true,fan:2,ac:true,mode:0});break;
      case 'off': s.fan=0;s.auto=false;s.ac=false;break;
      case 'warmer':case 'cooler':
        s.temp=THREE.MathUtils.clamp(s.temp+(action==='warmer' ? .5 : -.5),16,32);
        break;
      case 'fan': s.fan=(s.fan+1)%5;s.auto=false;if(!s.fan)s.ac=false;break;
      case 'ac': s.ac=!s.ac;s.auto=false;if(s.ac&&!s.fan)s.fan=1;break;
      case 'recirc': s.recirc=!s.recirc;break;
      case 'mode': s.mode=(s.mode+1)%4;s.auto=false;break;
      case 'defrost':s.mode=s.mode===3?0:3;s.auto=false;if(s.mode===3){s.fan=Math.max(2,s.fan);s.ac=true;}break;
    }
    lastHint=s.fan?['Feet','Face','Face + feet','Defrost'][s.mode]:'Fan off';
    return s.temp.toFixed(1)+'°C · '+(s.auto?'AUTO · ':'')+lastHint+(s.fan?' · Fan '+s.fan:'')+(s.ac?' · A/C':'')+(s.recirc?' · Recirculate':'');
  }
  return {settings,press,update(now){flash(enabled && (now-since)%(2*HALF_FLASH_MS)<HALF_FLASH_MS);},get hazards(){return enabled;}};
}
