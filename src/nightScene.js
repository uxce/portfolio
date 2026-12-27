import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { garageURL } from './models.js';
import {loadPS13} from './ps13.js';
import {bayToS14,rearCar} from './parking.js';
import {createWorkshop} from './workshop.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export async function loadRoom(onProgress) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return (await loader.loadAsync(garageURL, onProgress)).scene;
}

export function createNightScene({ scene, renderer, carModel, room }) {
  const floor = new THREE.Box3().setFromObject(carModel).min.y;
  const garage=new THREE.Group();
  scene.add(garage);
  room.position.y = floor;
  garage.add(room);

  const tubes = [[-2, 3], [2.5, 3], [-2, 0], [2.5, 0], [-2, -5], [2, -5]];
  tubes.forEach(([x, z], i) => {
    const l = new THREE.PointLight(0xffe6c4, i < 4 ? 8 : 3.5, 14, 1.7);
    l.position.set(x, floor + (i < 4 ? 3.3 : 1.9), z);
    garage.add(l);
  });

  // reflections: long tube strips for the paint
  const env = new THREE.Scene(); env.background = new THREE.Color(0x0b0d0e);
  const strip = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xdfeeff).multiplyScalar(4) });
  tubes.forEach(([x, z]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.1, 2), strip); m.position.set(x, 3, z); env.add(m); });
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(env, 0.02).texture;
  scene.environmentIntensity = 0.7;
  pmrem.dispose();

  scene.background = new THREE.Color(0x0b0d0e);
  scene.children.forEach((o) => { if (o.isAmbientLight) { o.intensity = 0.3; o.color.set(0xc8d4dc); } if (o.isDirectionalLight) o.intensity = 0.25; });


  weather(carModel);
  const meshes = []; room.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const workshop=createWorkshop(garage,room,carModel,floor);
  const key=new THREE.PointLight(0xffebde,0,3.9,1.8);
  key.position.set(1.35,floor+1.97,-4.47);
  garage.add(key);
  garage.applyMatrix4(bayToS14);
  garage.updateMatrixWorld(true);

  async function addCoupe(prepareMaterials) {
    const coupe = await loadPS13();
    coupe.name='PS13';
    coupe.rotation.y=rearCar.yaw;
    const bottom=new THREE.Box3().setFromObject(coupe,true).min.y;
    coupe.position.set(rearCar.x,floor+.022-bottom,rearCar.z);
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=256;
    const g=canvas.getContext('2d');
    g.filter='blur(10px)';g.fillRect(26,25,204,206);
    const shadow=new THREE.Mesh(new THREE.PlaneGeometry(2.35,5.61),
      new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,opacity:.92,depthWrite:false}));
    shadow.rotation.x=-Math.PI/2;
    shadow.position.y=bottom+.006;
    coupe.add(shadow);
    await prepareMaterials(coupe);
    garage.add(coupe);
    meshes.push(coupe);
    coupe.updateMatrixWorld(true);
    key.intensity=2.65;
    return coupe;
  }
  meshes.push(workshop.root);
  return {meshes,room,workshop,addCoupe};
}

// honest wear: no added dirt, just uneven gloss and slightly tired paint. Tune WEAR (0 = showroom).
const WEAR = 1.0;
function weather(car) {
  const done = new Set();
  car.traverse((o) => {
    const m = o.material;
    if (!m || done.has(m) || !/car_color|chrome|b5wheel/.test(m.name)) return;
    done.add(m);
    if (m.name === 'car_color_s14') {
      m.color.multiplyScalar(1 - 0.12 * WEAR);
      m.clearcoat = 1 - 0.35 * WEAR;
      m.clearcoatRoughness = 0.1 + 0.12 * WEAR;
    }
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uWear = { value: WEAR };
      sh.vertexShader = 'varying vec3 vWear;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvWear = position;');
      sh.fragmentShader = `varying vec3 vWear; uniform float uWear;
float wh(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
float wn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(mix(wh(i),wh(i+vec3(1,0,0)),f.x),mix(wh(i+vec3(0,1,0)),wh(i+vec3(1,1,0)),f.x),f.y),
mix(mix(wh(i+vec3(0,0,1)),wh(i+vec3(1,0,1)),f.x),mix(wh(i+vec3(0,1,1)),wh(i+vec3(1,1,1)),f.x),f.y),f.z);}
` + sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
float patchy = smoothstep(.35,.75, wn(vWear*3.)*.7 + wn(vWear*11.)*.3);
roughnessFactor = clamp(roughnessFactor + patchy*.22*uWear, 0., 1.);`);
    };
    m.needsUpdate = true;
  });
}
