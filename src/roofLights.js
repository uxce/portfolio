import * as THREE from 'three';

// The S14 has two lenses in the same mesh as several dash details.
// Volumes are in car coordinates (metres), independent of the car's world transform.
const bounds = (min, max) => new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max));
const fixtures = [
  {
    id: 'dome', lens: bounds([-.037,1.118,-.495],[.037,1.126,-.413]),
    hit: bounds([-.042,1.114,-.500],[.042,1.135,-.389]),
    intensity: 2.35, angle: 1.19, range: 0.96, forward: 0.15,
  },
  {
    id: 'map', lens: bounds([-.068,1.083,-.023],[.068,1.089,.026]),
    hit: bounds([-.083,1.080,-.064],[.083,1.098,.042]),
    intensity: 1.32, angle: 0.86, range: 0.92, forward: 0.11,
  },
];
const rocker = bounds([-.0149,1.1182,-.4098],[.0149,1.1262,-.3991]);

// Detach only the triangles completely inside the specified region. Keep the
// original buffers and material for the remaining car parts, including the radio.
function separate(surface, car, box, name, material) {
  if (!surface?.geometry.index) return null;
  const geo = surface.geometry;
  const matrix = car.matrixWorld.clone().invert().multiply(surface.matrixWorld);
  const position = geo.attributes.position;
  const v = new THREE.Vector3();
  const inside = new Uint8Array(position.count);
  for (let i = 0; i < position.count; i++) {
    inside[i] = box.containsPoint(v.fromBufferAttribute(position,i).applyMatrix4(matrix));
  }
  const take = [], keep = [];
  const index = geo.index.array;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i], b = index[i+1], c = index[i+2];
    (inside[a] && inside[b] && inside[c] ? take : keep).push(a,b,c);
  }
  if (!take.length) return null;
  const part = new THREE.BufferGeometry();
  const coords = [], normals = [];
  const n = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
  for (const i of take) {
    v.fromBufferAttribute(position,i).applyMatrix4(matrix);
    n.fromBufferAttribute(geo.attributes.normal,i).applyMatrix3(normalMatrix).normalize();
    coords.push(v.x,v.y,v.z);
    normals.push(n.x,n.y,n.z);
  }
  part.setAttribute('position', new THREE.Float32BufferAttribute(coords,3));
  part.setAttribute('normal', new THREE.Float32BufferAttribute(normals,3));
  part.computeBoundingBox();
  const center = part.boundingBox.getCenter(new THREE.Vector3());
  part.translate(-center.x,-center.y,-center.z);
  const mesh = new THREE.Mesh(part,material);
  mesh.name = name;
  mesh.position.copy(center);
  const remainder = new THREE.BufferGeometry();
  for (const [key, attr] of Object.entries(geo.attributes)) remainder.setAttribute(key,attr);
  remainder.setIndex(keep);
  surface.geometry = remainder;
  car.add(mesh);
  return mesh;
}

export function createRoofLights(car, reducedMotion = false) {
  car.updateMatrixWorld(true);
  const lenses = car.getObjectByName('Object_186');
  const trim = car.getObjectByName('Object_141');
  const lamps = new Map();
  for (const spec of fixtures) {
    const diffuser = new THREE.MeshStandardMaterial({
      color: 0x98a2a8, roughness: 0.68, metalness: 0, side: THREE.DoubleSide,
      emissive: 0xfff2dc, emissiveIntensity: 0,
    });
    const lens = separate(lenses,car,spec.lens,spec.id+'-lens',diffuser);
    if (!lens) continue;
    // Place the emitter below the visible diffuser. A finite, downward cone
    // confines the light to the seats and console without a glow under the car.
    const light = new THREE.SpotLight(0xfff2dc,0,spec.range,spec.angle,0.71,1.65);
    light.name = spec.id+'-light';
    light.position.copy(lens.position);
    light.position.y -= 0.012;
    light.target.position.copy(light.position);
    light.target.position.y -= 1;
    light.target.position.z += spec.forward;
    car.add(light,light.target);
    lamps.set(spec.id,{spec,lens,light,on:false,level:0});
  }

  const button = lamps.has('dome') && separate(trim,car,rocker,'dome-switch',
    new THREE.MeshStandardMaterial({color:0x75818a,roughness:0.58,side:THREE.DoubleSide,
      emissive:0xbcd7e6,emissiveIntensity:0.028}));
  const restX = button ? button.position.x : 0;
  const point = new THREE.Vector3();
  function identify(hit) {
    if (!hit) return null;
    if (button && hit.object === button) return 'dome';
    for (const {spec,lens} of lamps.values()) {
      if (hit.object === lens) return spec.id;
    }
    if (hit.object !== trim && hit.object !== lenses) return null;
    car.worldToLocal(point.copy(hit.point));
    for (const {spec} of lamps.values()) if (spec.hit.containsPoint(point)) return spec.id;
    return null;
  }
  // Hover checks use just two small boxes. Clicks still require the closest
  // visible car surface, so the light cannot be switched through a seat.
  const localRay = new THREE.Ray();
  const inverse = new THREE.Matrix4();
  function pointsAtLamp(ray) {
    localRay.copy(ray).applyMatrix4(inverse.copy(car.matrixWorld).invert());
    for (const {spec} of lamps.values()) if (localRay.intersectsBox(spec.hit)) return true;
    return false;
  }
  const isOn = id => lamps.get(id)?.on ?? false;
  function apply(lamp,level) {
    lamp.level = level;
    lamp.light.intensity = lamp.spec.intensity * level;
    lamp.lens.material.emissiveIntensity = level * 1.18;
    if (lamp.spec.id === 'dome' && button) {
      button.position.x = restX + 0.005 * level;
      button.material.emissiveIntensity = 0.028 + level * 0.20;
    }
  }
  function toggle(id,now = performance.now()) {
    const lamp = lamps.get(id);
    if (!lamp) return;
    lamp.on = !lamp.on;
    lamp.from = lamp.level;
    lamp.since = now;
    if (reducedMotion) apply(lamp,Number(lamp.on));
  }
  function update(now) {
    for (const lamp of lamps.values()) {
      const target = Number(lamp.on);
      if (lamp.level === target) continue;
      const t = THREE.MathUtils.smoothstep(now-lamp.since,0,lamp.on ? 150 : 260);
      apply(lamp,THREE.MathUtils.lerp(lamp.from,target,t));
    }
  }
  car.updateMatrixWorld(true);
  return {identify,pointsAtLamp,toggle,update,isOn,has: id => lamps.has(id)};
}
