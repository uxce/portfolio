// Dashboard geometry and UVs correspond to the supplied S14 car.glb.
// Only uniforms and the seven original needle rotations change at runtime.
import * as THREE from 'three';

import { IDLE_RPM, engineRPM, revRPM, ENGAGE_MS, WARMUP } from './engine.js';
export { IDLE_RPM, engineRPM };
export const FAN_TURNS_PER_SECOND = 0.42;
const TAU = Math.PI * 2;
const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;

// Indicated values are a warm, stationary engine. Each dial has its own zero
// and travel. In particular the auxiliary gauges were exported at arbitrary readings.
const needles = [
  // mesh, signal, zero correction, full travel (radians), normal to dial
  [165, 'water', -0.56, 1.26, false],
  [177, 'tach', 0, -3.41, false],
  [183, 'speed', 0, -3.83, false],
  [192, 'fuel', 0, -1.31, false],
  [236, 'pressure', 1.13, -4.71, true],
  [251, 'oil', 1.63, -4.71, true],
  [233, 'boost', -1.57, -3.14, true], // first third of turbo dial is vacuum
];



const vertexShader = `
  varying vec2 vDial;
  varying vec3 vPosition;
  void main(){
    vDial = uv;
    vPosition = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Draw directly on the original mapped surfaces. The wider mip samples add
// a small optical bleed without another full-screen pass or dynamic textures.
const fragmentShader = `
  uniform sampler2D art;
  uniform float power;
  uniform vec2 rotor;
  uniform vec4 climateSet; // degrees, fan, auto, compressor
  uniform float vent;
  uniform float recycle;
  uniform float blink;
  #ifdef CLIMATE
    float rect(vec2 p, vec2 halfSize){
      vec2 d=abs(p)-halfSize;
      return 1.-smoothstep(-1.,1.5,max(d.x,d.y));
    }
    float digit(vec2 p,int d) {
      p.x+=p.y*.12;
      int seg=d==0?63:d==1?6:d==2?91:d==3?79:d==4?102:d==5?109:d==6?125:d==7?7:d==8?127:111;
      float a=0.;
      if((seg&1)!=0)a=max(a,rect(p-vec2(0,-19),vec2(7,2)));
      if((seg&2)!=0)a=max(a,rect(p-vec2(9,-10),vec2(2,7)));
      if((seg&4)!=0)a=max(a,rect(p-vec2(9,10),vec2(2,7)));
      if((seg&8)!=0)a=max(a,rect(p-vec2(0,19),vec2(7,2)));
      if((seg&16)!=0)a=max(a,rect(p-vec2(-9,10),vec2(2,7)));
      if((seg&32)!=0)a=max(a,rect(p-vec2(-9,-10),vec2(2,7)));
      if((seg&64)!=0)a=max(a,rect(p,vec2(7,2)));
      return a;
    }
  #endif
  // Needle light spilling onto the dial. Each segment is measured on the
  // actual instrument plane, so the glow follows the moving tip at any angle.
  uniform vec4 shafts[4];
  float glow(vec2 point, vec4 segment, float width) {
    vec2 v = segment.zw - segment.xy;
    float u = clamp(dot(point-segment.xy,v) / max(dot(v,v),0.000001),0.0,1.0);
    vec2 d = (point - segment.xy - v*u) / width;
    return exp(-dot(d,d)) * smoothstep(0.03,0.24,u) * (1.0-0.43*u);
  }
  varying vec2 vDial;
  varying vec3 vPosition;
  void main() {
    vec2 p = vDial;
    #ifdef CLIMATE
      // Image_29 is 512 x 256. Transform the original four blades about
      // their hub in texel space, keeping the lettering completely fixed.
      vec2 dim = vec2(512.0,256.0);
      vec2 hub = vec2(99.5,126.5);
      vec2 delta = p*dim-hub;
      mat2 spin = mat2(rotor.x,-rotor.y, rotor.y,rotor.x);
      vec2 turned = (hub + spin*delta)/dim;
      vec2 sampling = (hub + spin*delta*0.94)/dim;
      float mask = 1.0-smoothstep(34.0,42.0,length(delta));
      float blade = texture2D(art, sampling, -0.4).g;
      float display = texture2D(art,p,-0.25).g;
      float core = mix(display, blade*1.65, mask);
      float haze = mix(textureLod(art,p,3.2).g,textureLod(art,turned,3.2).g,mask);
      float aura = textureLod(art,p,4.2).g;
      vec2 px=p*dim;
      if(px.x>294. && px.x<411. && px.y>105.){
        int n=int(floor(climateSet.x));
        core=digit(px-vec2(320,133),n/10)+digit(px-vec2(350,133),n%10)
          +rect(px-vec2(369,151),vec2(2.5))+digit((px-vec2(391,137))*1.2,fract(climateSet.x)>.25?5:0);
        haze=core*.55;aura=core*.22;
      }
      if((px.y<105. && px.x>275. && px.x<344. && climateSet.z<.5) ||
         (px.y<105. && px.x>=344. && px.x<390. && climateSet.w<.5)){
        core=0.;haze=0.;aura=0.;
      }
      if(px.x<150. && px.y>169.) {
        for(int i=0;i<4;i++)if(float(i)<climateSet.y)
          core+=rect(px-vec2(73.+float(i)*17.,179.-float(i)),vec2(6,2.+float(i)));
      }
      if(px.x<150. && climateSet.y<.5){core=0.;haze=0.;aura=0.;}
      if(px.x>148. && px.x<196.){
        if(vent==1.||vent==3.||climateSet.y<.5){core=0.;haze=0.;aura=0.;}
        if(vent>0. && climateSet.y>.5) {
          vec2 q=px-vec2(176,111);
          if(vent==3.)q=vec2(q.y,-q.x);
          core+=max(rect(q,vec2(15,2.5)),(1.-smoothstep(0.,1.6,abs(q.y)+abs(q.x-10.)-6.)));
        }
      }
      vec3 color = vec3(0.002,0.008,0.007) * power
        + vec3(0.23,1.0,0.76) * (power*(0.63*core + 0.31*haze + 0.12*aura));
    #else
      vec4 label = texture2D(art,p,-0.28);
      vec3 soft = textureLod(art,p,2.9).rgb;
      #ifdef BUTTONS
        vec3 color = vec3(0.42,0.87,0.84) * (0.005 + 0.505*power);
        if(vPosition.y<.632 && vPosition.x<0.)color=vec3(1.,.055,.012)*(.15+.21*power+blink);
        if(vPosition.y<.663 && vPosition.y>.64 && vPosition.x<-.03 && vPosition.x>-.056 && recycle>.5)
          color=vec3(.18,1.,.57)*power;
        gl_FragColor = vec4(color,label.a);
        return;
      #else
        vec3 ink = label.rgb;
        #ifdef POD
          // Only the printed face should light up, not the silver surround.
          float face = 1.0 - smoothstep(0.454,0.475,length(p-0.5));
          soft *= face;
          ink *= face;
        #endif
        vec3 lit = ink + 0.29*soft;
        float red = max(lit.r-lit.g,0.0);
        vec3 color = vec3(0.002,0.006,0.009)*power + (0.005+0.04*power)*label.rgb
          + power*(vec3(0.70,0.89,1.0)*lit.g + vec3(1.0,0.035,0.01)*red);
        #ifdef POD
          vec2 q = vec2(vPosition.x,dot(vPosition.yz,vec2(0.81915,0.57358)));
          float spill = glow(q,shafts[0],0.00165);
        #else
          vec2 q = vec2(vPosition.x,dot(vPosition.yz,vec2(0.934,0.358)));
          float spill = 0.0;
          for (int j=0;j<4;j++) spill += glow(q,shafts[j],0.0031);
        #endif
        color += vec3(0.33,0.022,0.009) * spill * power;
      #endif
    #endif
    gl_FragColor = vec4(color,1.0);
  }
`;

export function createInstruments(car, reducedMotion = false) {
  car.updateMatrixWorld(true);
  const get = id => car.getObjectByName('Object_' + id);
  const rotor = new THREE.Vector2(1, 0);
  const segments = needles.map(() => new THREE.Vector4(0,0,0,0));
  const climateSet={value:new THREE.Vector4(18,2,1,1)},vent={value:0},recycle={value:0};
  function illuminate(id, kind, first = 0) {
    const mesh = get(id);
    const power = { value: 0 };
    if (!mesh?.material.map) return power;
    const art = mesh.material.map;
    const decals = kind === 'BUTTONS';
    mesh.material = new THREE.ShaderMaterial({
      name: 'S14 ' + kind, defines: { [kind]: 1 },
      uniforms: { climateSet,vent,recycle,blink:{value:0},art: { value: art }, power, rotor: { value: rotor },
        shafts: { value: Array.from({length:4},(_,i)=>segments[first+i] ?? segments[0]) } },
      vertexShader, fragmentShader, side: THREE.DoubleSide,
      transparent: decals, depthWrite: !decals, toneMapped: false,
    });
    return power;
  }
  const cluster = illuminate(198, 'CLUSTER');
  const pods = [245,239,242].map((id,i) => illuminate(id, 'POD', i+4));
  const climate = illuminate(180, 'CLIMATE');
  const buttons = illuminate(323, 'BUTTONS');
  for (const id of [311,326]) {
    const glass = get(id);
    if (!glass) continue;
    glass.material = glass.material.clone();
    glass.material.transparent = true;
    glass.material.opacity = 0.14;
    glass.material.depthWrite = false;
  }
  const pointers = [];
  for (const [index,[id, signal, zero, range, pod]] of needles.entries()) {
    const mesh = get(id);
    if (!mesh) continue;
    // The GLB's mesh origins are already at the physical hubs. Keeping the
    // hierarchy intact also preserves the car's hit testing and scale.
    const axis = (pod ? new THREE.Vector3(0,0.57358,-0.81915)
                      : new THREE.Vector3(0,0.358,-0.934))
      .transformDirection(mesh.parent.matrixWorld.clone().invert());
    const rest = mesh.quaternion.clone();
    mesh.material = new THREE.MeshBasicMaterial({side: THREE.DoubleSide, toneMapped: false});
    const tip = new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,0);
    const origin = mesh.getWorldPosition(new THREE.Vector3());
    const up = pod ? new THREE.Vector3(0,0.81915,0.57358) : new THREE.Vector3(0,0.934,0.358);
    const shaft = segments[index];
    shaft.set(origin.x,origin.dot(up),0,0);
    const lamp = pod ? pods[index-4] : cluster;
    pointers.push({mesh,signal,zero,range,axis,rest,tip,shaft,up,lamp});
  }
  let start = null, caught=Infinity, crank=false, crankAt=0, scanning=false, last=0, rotation=0;
  let settings={temp:18,fan:2,auto:true,ac:true,mode:0};
  function setPhase(state,now){
    if(state==='off'){start=null;caught=Infinity;crank=false;paint(-1);return;}
    if(start===null){start=now;last=now;rotation=0;scanning=true;}
    crank=state==='cranking';
    if(crank){scanning=false;crankAt=now+ENGAGE_MS;}
    caught=state==='running'?now:Infinity;
  }
  let revTime=0;
  const values = {};
  const point = new THREE.Vector3();
  function paint(seconds) {
    const t = Math.max(0,seconds);
    const still = reducedMotion && seconds >= 0;
    const spinning=crank && start+t*1000>=crankAt;
    const lit = (still ? 1 : smooth(t,0,0.36))*(spinning ? .61 : 1);
    const ignition = start===null ? -1 : t - (caught-start)/1000;
    const scan = still || !scanning || ignition>=0 ? 0 : smooth(t,0.30,1.04) * (1-smooth(t,1.09,1.89));
    const starter=spinning&&!still ? 208+21*Math.sin(t*41) : 0;
    const rpm = ignition<0 ? starter : still ? IDLE_RPM : Math.max(engineRPM(ignition),revTime>0?revRPM(revTime):0,208*(1-smooth(ignition,0,.11)));
    const running = ignition<0 ? 0 : still ? 1 : smooth(ignition,0,0.47);
    const load = (rpm - IDLE_RPM) / 1000;
    cluster.value = lit * (0.81 + 0.22*Math.exp(-((t-0.39)**2)/0.026));
    for (let i=0;i<3;i++) pods[i].value = 0.89 * (still ? 1 : smooth(t,0.06+i*0.075,0.4+i*0.075));
    climate.value = (still ? 1 : smooth(t,0.33,0.76))*(spinning ? .54 : 1);
    buttons.value = climate.value;
    climateSet.value.set(settings.temp,settings.fan,+settings.auto,+settings.ac);
    vent.value=settings.mode;recycle.value=+!!settings.recirc;
    const phase=still?0:rotation;
    rotor.set(Math.cos(phase),Math.sin(phase));

    // The 0–1k interval spans about 0.34 rad on the printed dial.
    values.tach = rpm < 1000 ? rpm * 0.0001 : 0.1 + 0.9 * (rpm - 1000) / 7000;
    values.speed = 0;
    values.water = (still ? .49 : .06*smooth(t,.76,1.75)+.43*smooth(ignition,2,WARMUP));
    values.fuel = (still ? 1 : smooth(t,1.15,2.41))*0.68;
    values.pressure = running*Math.min(.86,0.205+0.14*load);
    values.oil = (still ? .395 : .04*smooth(t,.76,1.75)+.355*smooth(ignition,4,WARMUP+8));
    values.boost = running*(revTime && !still ? -.30+.76*smooth(revTime,.5,7.25)*(1-smooth(revTime,7.3,8.1)) : -.30-.07*load);
    for (const {mesh,signal,zero,range,axis,rest,tip,shaft,up,lamp} of pointers) {
      const reading = mix(values[signal],1,scan);
      mesh.quaternion.setFromAxisAngle(axis,zero+range*reading).multiply(rest);
      mesh.updateMatrix();
      point.copy(tip).applyMatrix4(mesh.matrix).applyMatrix4(mesh.parent.matrixWorld);
      shaft.z = point.x;
      shaft.w = point.dot(up);
      const light = lamp.value;
      mesh.material.color.setRGB(0.009+1.48*light,0.002+0.068*light,0.001+0.019*light);
    }
  }
  function startCluster(delay=0,now=performance.now()) {
    start = now + delay;last=start;rotation=0;caught=reducedMotion?start:start+1910;crank=false;scanning=true;
    paint(-1);
  }
  function update(now) {
    if (start === null || now < start) return;
    const delta=Math.max(0,(now-last)/1000);
    last=now;
    if(!crank) rotation=(rotation+delta*TAU*FAN_TURNS_PER_SECOND*settings.fan*.5)%TAU;
    paint((now-start)/1000);
  }
  paint(-1);
  return {setRev(t){revTime=t;},startCluster,update,setPhase,setClimate(s){settings=s;},stopCluster(){setPhase('off',0);}};
}
