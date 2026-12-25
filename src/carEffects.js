import { createInstruments } from './instruments.js';
import * as THREE from 'three';

// ---- day / night by the visitor's clock (test with ?time=day or ?time=night) ----
export function startDayNight(scene) {
  const ambient = scene.children.find((o) => o.isAmbientLight);
  const sun = scene.children.find((o) => o.isDirectionalLight);
  const forced = new URLSearchParams(location.search).get('time');
  const apply = () => {
    const h = new Date().getHours();
    const day = forced ? forced === 'day' : h >= 7 && h < 19;
    scene.background.set(day ? 0x2b333d : 0x0a0806);
    ambient.intensity = day ? 1.5 : 0.85;
    sun.intensity = day ? 2.4 : 1.35;
    sun.color.set(day ? 0xfff1dc : 0xffffff);
  };
  apply();
  setInterval(apply, 60000);
}

// ---- ground, headlight beams, instrument cluster ----
const MODES = [{ lamp: 1, beam: 14 }, { lamp: 2.2, beam: 55 }, { lamp: 0, beam: 0 }]; // low, high, off

export function createCarEffects(scene) {
  const fade = document.createElement('canvas');
  fade.width = fade.height = 256;
  const ctx = fade.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 30, 128, 128, 128);
  g.addColorStop(0, '#fff');
  g.addColorStop(1, '#000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(14, 64),
    new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.95, transparent: true, alphaMap: new THREE.CanvasTexture(fade) })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.visible = false;
  scene.add(ground);

  const beams = [0.58, -0.58].map((x) => {
    const spot = new THREE.SpotLight(0x9fd3ff, 0, 16, 0.5, 0.7, 1.5);
    spot.position.set(x, 0.53, 2.2);
    spot.target.position.set(x * 1.6, -0.2, 6.5);
    scene.add(spot, spot.target);
    return spot;
  });

  let lamps = [];
  let instruments;
  let mode = 0;

  function attach({ carModel, headlightL, headlightR }) {
    ground.position.y = new THREE.Box3().setFromObject(carModel).min.y;
    ground.visible = true;
    lamps = [headlightL, headlightR].map((light) => ({ light, full: light.intensity }));
    instruments = createInstruments(carModel, window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function setMode(next) {
    mode = next % MODES.length;
    lamps.forEach(({ light, full }) => { light.intensity = full * MODES[mode].lamp; });
    beams.forEach((b) => { b.intensity = MODES[mode].beam; });
  }

  // returns true if the click was on a headlight
  function clickHeadlight(point) {
    if (!lamps.some(({ light }) => light.position.distanceTo(point) < 0.35)) return false;
    setMode(mode + 1);
    return true;
  }

  return {
    ground, attach, setMode, clickHeadlight,
    setPhase: (phase,now) => instruments?.setPhase(phase,now),
    setRev: t => instruments?.setRev(t),
    setClimate: (settings) => instruments?.setClimate(settings),
    startCluster: (delay,now) => instruments?.startCluster(delay,now),
    stopCluster: () => instruments?.stopCluster(),
    update: (now) => instruments?.update(now),
  };
}
