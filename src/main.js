import './style.css';
import {limitOrbit} from './parking.js';
import { createCarEffects } from './carEffects.js';
import { createNightScene } from './nightScene.js';
import { initMusicPlayer } from './musicPlayer.js';
import { createScreenTexture } from './screenTexture.js';
import { createFilmGrain } from './filmGrain.js';
import { createSidebar } from './sidebar.js';
import { createExteriorOverlay } from './exteriorOverlay.js';
import { createResumeViewer } from './resumeViewer.js';
import { createSceneSetup } from './sceneSetup.js';
import { createCompositorFix } from './compositorFix.js';
import { loadCar } from './carLoader.js';
import { createIntroScreen } from './introScreen.js';
import { createHeroLoop, HERO_SHOTS } from './heroLoop.js';
import { createCameraRig } from './cameraRig.js';
import { createScreenOS } from './screenOS.js';
import { createCarInteraction } from './carInteraction.js';
import { createDebugHotkeys } from './debugHotkeys.js';
import { createHudClock } from './hudClock.js';
import { createGlitchTitle } from './glitchTitle.js';
import { createGallery } from './gallery.js';
import { createModelOutline } from './modelOutline.js';
import { createClasses } from './classes.js';
import { INTRO_CAM_POS, INTRO_CAM_TARGET, INTRO_PULL_VIA, INTRO_PULL_MS } from './positions.js';

const { scene, camera, renderer, lens, screenFrame, syncFrame } = createSceneSetup();
const compositorFix = createCompositorFix();
const modelOutline = createModelOutline({ scene, camera, composer: lens.composer });

const carEffects = createCarEffects(scene);
const musicPlayer = initMusicPlayer();
const stereo = createScreenTexture();
const { texture: screenTex, draw: drawScreenTexture } = stereo;
const filmGrain = createFilmGrain('grainCanvas');
const introGrain = createFilmGrain('introGrainCanvas');
const heroLoop = createHeroLoop(camera);

const gallery = createGallery();
createClasses();

const resumeViewer = createResumeViewer();

let screenOS;

const exteriorOverlay = createExteriorOverlay({
  onProjectOpen: (id) => {
    exteriorOverlay.close();
    screenOS.goToScreenTab('projects', id);
  },
});
const sidebar = createSidebar({
  musicPlayer,

  onNav: (tabId) => {
    if (tabId === 'resume') { resumeViewer.open(); return; }
    const state = cameraRig.getDestination();
    const insideCar = state === 'interior' || state === 'screen';
    if(state==='doorway' && tabId==='home'){ screenOS.goHome(); return; }
    if (insideCar) {
      tabId === 'home' ? screenOS.goHome() : screenOS.goToScreenTab(tabId);
    } else if (tabId === 'home') {
      exteriorOverlay.close();
    } else {
      exteriorOverlay.open(tabId);
    }
  },
});

const cameraRig = createCameraRig({ camera, renderer, screenFrame, lens });
camera.position.copy(INTRO_CAM_POS);
camera.lookAt(INTRO_CAM_TARGET);
cameraRig.setHooks({
  onEnterExterior: doorTarget => heroLoop.start(doorTarget),
  onIdleFromFreeLook: () => cameraRig.beginTransition(HERO_SHOTS[0].startPos, HERO_SHOTS[0].startTarget, 'exterior'),
});

screenOS = createScreenOS({ cameraRig, heroLoop, openImage: gallery.openImage });
cameraRig.setHooks({ onEnterScreen: screenOS.revealScreenPanel });

const extGalleryMoreBtn = document.getElementById('extGalleryMore');
if (extGalleryMoreBtn) extGalleryMoreBtn.addEventListener('click', () => {
  exteriorOverlay.close();
  screenOS.goToScreenTab('gallery');
});

const carInteraction = createCarInteraction({ camera, renderer, cameraRig, screenOS, musicPlayer, exteriorOverlay, resumeViewer, carEffects, stereo });

if (import.meta.env.DEV) createDebugHotkeys({ camera, cameraRig, kickFilterRepaint: compositorFix.kick });
createHudClock();

const introScreen = createIntroScreen({ fisheye: lens.uniforms.strength.value });
let introActive = true;
import {createWalk} from './walk.js';
let workshop,walker;


let headlights = [];
function setHeadlights(k) {
  headlights.forEach((h) => { h.light.intensity = h.full * k; });
}

// no download progress for 20s: offer the simple version
let stallTimer;
function watchStall() {
  clearTimeout(stallTimer);
  stallTimer = setTimeout(() => window.showSimple(true), 20000);
}
watchStall();

const carReady = new Promise((resolve) => {
  loadCar({
    scene,
    screenTexture: screenTex,
    onProgress: (p) => { watchStall(); introScreen.setProgress(p); },
    onLoaded: ({ carModel, headlightL, headlightR }) => {
      carInteraction.setCarModel(carModel);
      carEffects.attach({ carModel, headlightL, headlightR });
      createNightScene({ scene, renderer, carModel }).then((lot) => {
      carEffects.ground.visible = false;
      workshop=lot.workshop;
      carInteraction.setFrames(workshop.frames,lot.coupe);
      walker=createWalk({camera,cameraRig,canvas:renderer.domElement,roots:[lot.room,workshop.root],
        hasCoupe:!!lot.coupe,shot:HERO_SHOTS[0],blocked:()=>introActive||resumeViewer.isOpen()||exteriorOverlay.isOpen()||
          !!document.querySelector('dialog[open], #photoLightbox.visible')});
      modelOutline.setSkip([carEffects.ground, ...lot.meshes]);
      modelOutline.begin();
      headlights = [headlightL, headlightR].map((light) => ({ light, full: light.intensity }));
      headlights.forEach((h) => { h.light.intensity = 0; });
      clearTimeout(stallTimer);
      resolve();
      }).catch(() => window.showSimple(true));
    },
    onError: () => window.showSimple(true),
  });
});

const fontsReady = Promise.all([
  document.fonts.load('26px "Bebas Neue"'),
  document.fonts.load('12px "Space Mono"'),
  document.fonts.load('bold 12px "Space Mono"'),
  document.fonts.load('600 16px "Rajdhani"'),
  document.fonts.load('700 16px "Rajdhani"'),
]).catch(() => {});

Promise.all([carReady, fontsReady]).then(() => introScreen.setProgress(1));

introScreen
  .complete({
    onFrame: ({ build, eye }) => {
      modelOutline.setBuild(build);
      setHeadlights(1 - Math.pow(1 - eye, 3));
    },
  })
  .catch((err) => console.error('[intro] timeline failed, skipping ahead:', err))
  .then(async () => {
    createGlitchTitle();
    carEffects.setMode(0);
    document.body.classList.add('intro-fade');
    document.body.classList.remove('intro-active');
    setTimeout(() => document.body.classList.remove('intro-fade'), 1100);
    modelOutline.blendToCar();
    cameraRig.beginTransition(HERO_SHOTS[0].startPos, HERO_SHOTS[0].startTarget, 'exterior', {
      duration: INTRO_PULL_MS,
      via: INTRO_PULL_VIA,

    });
    await introScreen.reveal();
    introActive = false;
    screenOS.openFromHash();
  });

document.addEventListener('visibilitychange', () => {
  const now = performance.now();
  if(document.hidden){cameraRig.pause(now);heroLoop.pause(now);return;}
  cameraRig.resumeFromHidden(now);
  heroLoop.resetClock(now);
});

drawScreenTexture();
function animate() {
  requestAnimationFrame(animate);
  syncFrame(performance.now());
  const camState = cameraRig.getState();
  if (camState === 'interior' || camState === 'transitioning' || carInteraction.phase!=='off') drawScreenTexture();
  filmGrain.draw();
  if (introActive) introGrain.draw();
  sidebar.update();

  if (camState === 'transitioning') {
    cameraRig.updateTransition();
  } else if (camState === 'interior') {

    if (cameraRig.isCalibrating()) cameraRig.getControls().update();
    else cameraRig.applyLook();
  } else if (camState === 'screen') {

  } else if (camState === 'exterior') {
    heroLoop.update();
  } else if (camState === 'freelook') {
    cameraRig.getControls().update();
  }
  if (camState === 'freelook') {
    // keep the camera inside the garage walls
    const p = camera.position;
    p.x = Math.max(-4.8, Math.min(5.7, p.x));
    p.y = Math.min(4.4, p.y);
    p.z = Math.max(-7, Math.min(4.8, p.z));
    limitOrbit(p);
    camera.lookAt(cameraRig.getControls().target);
  }
  // ease the lens back to normal once the cinematic shots end
  if (camState !== 'transitioning' && camState !== 'exterior' && camState !== 'walk' && Math.abs(camera.fov - 45) > 0.01) {
    camera.fov += (45 - camera.fov) * 0.12;
    camera.updateProjectionMatrix();
  }
  const now = performance.now();
  walker?.update(now);
  workshop?.update(now);
  carInteraction.update(now);
  carEffects.update(now);
  lens.composer.render();
}
animate();