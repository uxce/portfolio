import * as THREE from 'three';
import {bayToS14} from './parking.js';
import { ease } from './cameraPath.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const bay=(...xyz)=>v(...xyz).applyMatrix4(bayToS14);
const shot = (startPos, endPos, startTarget, endTarget, fov, shake, duration) =>
  ({ startPos, endPos, startTarget, endTarget, fov, shake, duration });

// shake: 0 = locked off, 1 = aggressive. roll follows it.
export const HERO_SHOTS = [
  // the reveal: low three-quarter, slow push
  shot(v(3.3, 0.66, 3.69), v(2.83, 0.83, 3.22), v(0, 0.7, 0.5), v(0, 0.7, 0.2), 42, 0.15, 10000),
  // from the mezzanine, looking down
  shot(v(-3.25, 4.15, -.63), v(-1.45, 4.08, -1.68), v(0, 0.4, 0.3), v(0, 0.4, 0), 45, 0, 11000),
  // wide side profile
  shot(v(-4.18, 0.9, 1.45), v(-4.36, 0.9, -.93), v(0, 0.75, 0.3), v(0, 0.75, -0.3), 52, 0, 10000),
  // aggressive: low off the nose
  shot(v(-1.9, 0.3, 4.7), v(-1.4, 0.34, 4.0), v(0, 0.65, 1.2), v(0, 0.7, 1.0), 44, 1, 7000),
  // Drift forward from the foot of the stairs with both cars in frame.
  shot(bay(4.33,1.58,3.84),bay(4.03,1.42,3.48),bay(.1,.74,-1.54),bay(.14,.67,-1.42),61,0,8700),
  // high crane across the front
  shot(v(3.3, 2.55, 3.66), v(0.2, 2.96, 4.63), v(0, 0.4, 0), v(0, 0.4, -0.4), 50, 0, 10000),
  // aggressive: low off the tail
  shot(bay(3.15, .48, -2.98), bay(2.65, .53, -2.86), v(0, 0.8, -0.9), v(0, 0.8, -0.6), 42, 0.8, 7000),
];

export function createHeroLoop(camera) {
  const hud = document.getElementById('hud');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const target = new THREE.Vector3();

  let doorShot=null;
  let pauseTime=null;
  let index = 0;
  let began = 0;
  let started = false;
  let entryFov=camera.fov;

  function start(doorTarget=null) {
    // Continue the exact driver-side framing once, then cut to the reveal.
    doorShot=null;
    if(doorTarget){
      const eye=camera.position.clone();
      const end=eye.clone();
      end.x-=Math.min(.38,Math.max(0,eye.x+4.78));
      end.y+=.07;
      end.z-=.14;
      const aim=doorTarget.clone();
      doorShot=shot(eye,end,aim,aim.clone().add(v(.23,-.035,.14)),camera.fov,0,3600);
    }
    entryFov=camera.fov;
    index = doorShot ? -1 : 0;
    began = performance.now();
    started = true;
    update();
    if (hud) hud.classList.add('visible');
  }

  function update() {
    if (!started) return;
    const now = performance.now();
    let s = doorShot ?? HERO_SHOTS[index];
    let elapsed = still?0:now-began;
    if (elapsed >= s.duration) {
      doorShot=null;
      index = (index + 1) % HERO_SHOTS.length;
      began = now;
      s = HERO_SHOTS[index];
      entryFov=s.fov;
      elapsed = 0;
    }

    const t = Math.min(elapsed / s.duration, 1);
    const eased = ease(t);
    camera.position.lerpVectors(s.startPos, s.endPos, eased);

    target.lerpVectors(s.startTarget, s.endTarget, eased);
    camera.up.set(0, 1, 0);
    const settle=THREE.MathUtils.smoothstep(elapsed,0,1350);
    camera.fov = index===0?THREE.MathUtils.lerp(entryFov,s.fov,settle):s.fov;
    camera.updateProjectionMatrix();
    camera.lookAt(target);

    if (s.shake && !still) {
      const amount=settle*THREE.MathUtils.smoothstep(s.duration-elapsed,0,1350);
      const q = now / 1000;
      const wave = (a, b) => Math.sin(q * a) * 0.6 + Math.sin(q * b + 1.7) * 0.4;
      const k = 0.0015 * s.shake * amount;
      camera.rotateX(wave(5.3, 11.9) * k);
      camera.rotateY(wave(4.1, 9.7) * k);
      camera.rotateZ(wave(1.3, 3.1) * k * 1.5 + 0.008 * s.shake * amount);
    }
  }

  function resetClock(now) {
    if(pauseTime!==null)began+=now-pauseTime;
    pauseTime=null;
  }

  return { start, update, resetClock,pause(now){pauseTime=now;} };
}
