import * as THREE from 'three';
import { coldFraction, engineRPM, revRPM } from './engine.js';

// Centre of the polished outlet in the S14 coordinate system.
export const tailpipe = new THREE.Vector3(.418, .208, -2.25);

// A fixed pool of camera-facing wisps. All particles share one draw call.
function createVapor() {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      seconds: { value: 0 }, stopped: { value: 0 },
      density: { value: 0 }, throttle: { value: 0 },
    },
    vertexShader: `
      uniform float seconds, stopped, density, throttle;
      varying vec2 coord;
      varying float opacity, seed;
      float rand(float n) { return fract(sin(n * 31.73) * 4375.21); }
      void main() {
        float age = mod(seconds - float(gl_InstanceID) * .06, 1.8);
        float birth = seconds - age;
        seed = rand(floor(birth / .06 + .5));
        float spin = rand(seed + 1.) * 2. - 1.;
        float t = age / 1.8;
        // The jet slows as it mixes with the air, then drifts up and sideways.
        float travel = (1. - exp(-1.25 * age)) * (.93 + seed * .34 + throttle * .4);
        vec3 drift = vec3(.075 * travel + t * (.18 * spin + .08 * sin(seconds * 2. + seed)),
                          .035 * travel + t * t * (.36 + seed * .31),
                          -.02 - travel);
        vec4 center = modelViewMatrix * vec4(drift, 1.);
        center.xy += position.xy * (.15 + t * (.63 + seed * .48));
        gl_Position = projectionMatrix * center;
        float a = seed * 6.28 + spin * age;
        coord = mat2(cos(a), sin(a), -sin(a), cos(a)) * (uv * 2. - 1.);
        opacity = density * (.6 + seed * .6) * smoothstep(0., .045, age)
                  * (1. - smoothstep(.12, 1., t)) * step(-.001, birth)
                  * step(stopped, age);
      }`,
    fragmentShader: `
      varying vec2 coord;
      varying float opacity, seed;
      float hash(vec2 p) {
        vec3 q = fract(p.xyx * .1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3. - 2.*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
                   mix(hash(i+vec2(0,1)), hash(i+vec2(1)), f.x), f.y);
      }
      void main() {
        vec2 p = coord * 2.5 + seed * 45.;
        float cloud = .65 * noise(p) + .35 * noise(p * 2.7);
        float edge = 1. - smoothstep(.05, 1., length(coord) + .38 * (.5 - cloud));
        gl_FragColor = vec4(.62, .66, .69, opacity * edge * cloud);
      }`,
  });
  const vapor = new THREE.InstancedMesh(new THREE.PlaneGeometry(), material, 30);
  vapor.name = 'Exhaust vapor';
  vapor.position.copy(tailpipe);
  vapor.visible = false;
  vapor.frustumCulled = false;
  vapor.raycast = () => {};
  return vapor;
}

export function createExhaust(model, reduced) {
  const parts = ['Exhaust_tip', 'Exhaust_bore', 'Muffler'].map(name => model.getObjectByName(name));
  if (reduced || parts.some(part => !part)) return null;
  const rest = parts.map(part => part.position.clone());
  const vapor = createVapor();
  (model.parent || model).add(vapor);
  const u = vapor.material.uniforms;
  let start = null, stop = null, previous = 0, phase = 0;
  return function update(now, running, revTime) {
    if (!running && start === null) return;
    if (running && (start === null || stop !== null)) {
      start = previous = now;
      stop = null;
      vapor.visible = true;
    }
    if (!running && stop === null) {
      stop = now;
      parts.forEach((part, i) => part.position.copy(rest[i]));
    }
    const age = (now - start) / 1000;
    u.seconds.value = age;
    u.stopped.value = running ? 0 : (now - stop) / 1000;
    if (!running) {
      if (u.stopped.value >= 1.8) { vapor.visible = false; start = null; }
      return;
    }
    const rpm = Math.max(engineRPM(age), revTime ? revRPM(revTime) : 0);
    const load = THREE.MathUtils.smoothstep(rpm, 1500, 7000);
    const cold = coldFraction(age);
    u.density.value = .054 + .095 * cold + .055 * load;
    u.throttle.value = load;
    // Rubber hangers absorb the high frequencies. Move all three pieces together.
    phase += (now - previous) * .001 * 2 * Math.PI * Math.min(14, rpm / 120);
    previous = now;
    const amplitude = .0012 + .0009 * cold + .001 * load;
    const dx = amplitude * .48 * Math.sin(phase * .74);
    const dy = amplitude * (Math.sin(phase) + .22 * Math.sin(phase * 1.63));
    parts.forEach((part, i) => part.position.set(rest[i].x + dx, rest[i].y + dy, rest[i].z));
    vapor.position.set(tailpipe.x + dx, tailpipe.y + dy, tailpipe.z);
  };
}
