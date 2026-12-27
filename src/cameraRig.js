import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { orbitPath, ease } from './cameraPath.js';
import { interiorCamPos, interiorCamTarget, heroCamTarget } from './positions.js';

export function createCameraRig({ camera, renderer, screenFrame, lens }) {
  const hud = document.getElementById('hud');
  const hudHint = document.querySelector('.hud-hint');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const TRANSITION_MS = 1600;
  const LOOK_SENSITIVITY = 0.0025;
  const MAX_PITCH = Math.PI / 2 - 0.1;
  const FREE_LOOK_IDLE_MS = 7000;
  const FISHEYE_EXTERIOR = { strength: 0.30, zoom: 1.12 };
  const FISHEYE_FLAT      = { strength: 0.0,  zoom: 1.0 };

  let camState = 'exterior';
  let destination = 'exterior';
  let controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(heroCamTarget);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 3;
  controls.maxDistance = 6;
  controls.minPolarAngle = Math.PI / 6;
  controls.maxPolarAngle = Math.PI / 1.9;
  controls.enabled = false;
  controls.update();

  let hooks = { onEnterScreen: () => {}, onEnterExterior: () => {}, onIdleFromFreeLook: () => {} };
  const transitionStartListeners = [];

  let calibrating = false;
  function setCalibrating(v) { calibrating = v; }
  function isCalibrating() { return calibrating; }

  let lookYaw = 0;
  let lookPitch = 0;
  let goalYaw=0,goalPitch=0,lastLook=0;
  let isLooking = false;
  let pan = null;
  function revealDash(){
    if (camState !== 'interior') return;
    const d=interiorCamTarget.clone().sub(interiorCamPos).normalize();
    const yaw=Math.atan2(d.x,d.z);
    const delta=Math.atan2(Math.sin(yaw-lookYaw),Math.cos(yaw-lookYaw));
    if(Math.abs(delta)>.8) return;
    pan={start:performance.now(),yaw:lookYaw,pitch:lookPitch,delta,to:Math.asin(d.y)};
  }
  let lastPointerX = 0;
  let lastPointerY = 0;

  function setLookFromDirection(fromPos, toTarget) {
    const dir = new THREE.Vector3().subVectors(toTarget, fromPos).normalize();
    lookPitch = Math.asin(dir.y);
    lookYaw = Math.atan2(dir.x, dir.z);
    goalYaw=lookYaw;goalPitch=lookPitch;lastLook=performance.now();
  }

  function applyLook() {
    const now=performance.now();
    const weight=reduced?1:1-Math.exp(-Math.max(0,now-lastLook)/46);
    lastLook=now;
    if (pan) {
      const t=THREE.MathUtils.smoothstep(performance.now()-pan.start,120,1610);
      lookYaw=pan.yaw+pan.delta*t;
      lookPitch=THREE.MathUtils.lerp(pan.pitch,pan.to,t);
      goalYaw=lookYaw;goalPitch=lookPitch;
      if (t===1) pan=null;
    } else {
      lookYaw+=(goalYaw-lookYaw)*weight;
      lookPitch+=(goalPitch-lookPitch)*weight;
    }
    const dir = new THREE.Vector3(
      Math.cos(lookPitch) * Math.sin(lookYaw),
      Math.sin(lookPitch),
      Math.cos(lookPitch) * Math.cos(lookYaw)
    );
    camera.position.copy(interiorCamPos);
    camera.lookAt(interiorCamPos.clone().add(dir));
  }

  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (camState === 'interior') {
      pan=null;
      isLooking = true;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
    }
  });
  for (const event of ['pointerup', 'pointercancel', 'blur']) {
    window.addEventListener(event, () => { isLooking = false; });
  }
  window.addEventListener('pointermove', (e) => {
    if (!isLooking || camState !== 'interior') return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    goalYaw -= dx * LOOK_SENSITIVITY;
    goalPitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, goalPitch - dy * LOOK_SENSITIVITY));
  });

  let freeLookIdleTimer = null;
  function clearFreeLookIdleTimer() {
    if (freeLookIdleTimer) {
      clearTimeout(freeLookIdleTimer);
      freeLookIdleTimer = null;
    }
  }
  function armFreeLookIdleTimer() {
    clearFreeLookIdleTimer();
    freeLookIdleTimer = setTimeout(() => {
      if (camState === 'freelook') hooks.onIdleFromFreeLook();
    }, FREE_LOOK_IDLE_MS);
  }
  function resetFreeLookIdleTimer() {
    if (camState === 'freelook') armFreeLookIdleTimer();
  }
  renderer.domElement.addEventListener('pointerdown', resetFreeLookIdleTimer);
  renderer.domElement.addEventListener('pointermove', resetFreeLookIdleTimer);
  renderer.domElement.addEventListener('wheel', resetFreeLookIdleTimer, { passive: true });

  let transitionStartTime = 0;
  let tweenStartPos = new THREE.Vector3();
  let tweenEndPos = new THREE.Vector3();
  let tweenStartTarget = new THREE.Vector3();
  let tweenEndTarget = new THREE.Vector3();
  let transitionCurve = null;
  let transitionDuration = TRANSITION_MS;
  let arc=null,delay=0,initialFov=45;
  const initialRotation=new THREE.Quaternion(),finalRotation=new THREE.Quaternion();
  const lookMatrix=new THREE.Matrix4();
  const exterior=s=>['engine','exterior','freelook','walk','doorway'].includes(s);
  let pausedAt=null;
  let onTransitionFinish = null;
  let tweenStartFisheye = { ...FISHEYE_EXTERIOR };
  let tweenEndFisheye = { ...FISHEYE_EXTERIOR };

  function beginTransition(toPos, toTarget, nextState, opts = {}) {
    pan=null;
    const interrupted = camState === 'transitioning';
    const fromState = interrupted ? destination : camState;
    const closingDoor=fromState==='doorway' && nextState==='exterior';
    if(closingDoor){
      // Keep the driver-side shot through the latch, including click-away and Home.
      toPos=camera.position.clone();
      toTarget=toPos.clone().addScaledVector(camera.getWorldDirection(new THREE.Vector3()),2.55);
      opts={duration:1200,delay:.5};
    }
    destination = nextState;

    if (import.meta.env?.DEV) console.log(`[transition] START ${fromState} -> ${nextState} @ ${performance.now().toFixed(0)}ms`);
    camState = 'transitioning';
    controls.enabled = false;
    isLooking = false;
    camera.up.set(0, 1, 0);
    clearFreeLookIdleTimer();

    transitionStartListeners.forEach((fn) => fn(nextState, fromState));

    const doorway=nextState==='doorway';
    const engine=nextState==='engine';
    const isExteriorish = exterior(nextState);

    if (hud) hud.classList.toggle('visible', nextState !== 'screen');

    document.body.classList.toggle('hud-hidden', !isExteriorish);

    screenFrame.classList.toggle('expanded', !isExteriorish);
    if(nextState==='walk'){
      if(hudHint) hudHint.textContent=matchMedia('(pointer: coarse)').matches?'Move with pad · Drag to look · Tap car':'WASD to move · Drag to look · Click car';
    }else if(engine){
      if(hudHint) hudHint.textContent='SR20DET · Drag to inspect · Hood or Esc to close';
    }else if (doorway) {
      if(hudHint) hudHint.textContent='Click the doorway to enter · Click away to close';
    } else if (nextState === 'interior') {
      if (hudHint) hudHint.textContent = 'Turn the key by the steering wheel · Drag to look around · Esc to exit';
    } else if (isExteriorish) {
      if (hudHint) hudHint.textContent = 'Click hood (B), body or lights · K credentials';
    }

    tweenStartFisheye = {
      strength: lens.uniforms.strength.value,
      zoom: lens.uniforms.zoom.value,
    };
    tweenEndFisheye = isExteriorish && !doorway && !engine && nextState!=='walk' ? FISHEYE_EXTERIOR : FISHEYE_FLAT;

    tweenStartPos.copy(camera.position);
    tweenEndPos.copy(toPos);
    tweenEndTarget.copy(toTarget);
    initialRotation.copy(camera.quaternion);
    initialFov=camera.fov;
    finalRotation.setFromRotationMatrix(lookMatrix.lookAt(toPos,toTarget,camera.up));
    const direction=camera.getWorldDirection(new THREE.Vector3());
    tweenStartTarget.copy(camera.position).addScaledVector(direction,Math.max(1,camera.position.length()));
    transitionStartTime=performance.now();
    delay=opts.delay??0;
    arc=null;
    transitionCurve=null;
    if(closingDoor){
      tweenStartTarget.copy(toTarget);
    }else if(opts.via){
      transitionCurve=new THREE.QuadraticBezierCurve3(tweenStartPos.clone(),opts.via.clone(),toPos.clone());
    }else if(nextState==='walk'||(fromState==='walk'&&nextState==='exterior')){
      // Direct blend to eye level or cut back to the establishing shot.
    }else if(exterior(fromState)&&isExteriorish){
      arc=orbitPath(tweenStartPos,tweenEndPos);
    }else if(fromState==='doorway'||nextState==='doorway'){
      // Pass through the window opening behind the moving leading edge.
      const guides=[new THREE.Vector3(-1.43,1.005,-.49),new THREE.Vector3(-.82,.944,-.154)];
      if(nextState==='doorway')guides.reverse();
      transitionCurve=new THREE.CatmullRomCurve3([tweenStartPos.clone(),...guides,toPos.clone()]);
    }
    transitionDuration=reduced?1:Math.max(opts.duration??TRANSITION_MS,arc?920+arc.turn*640:0);
    if(reduced)delay=0;

    onTransitionFinish = () => {
      camState = nextState;

      controls.dispose();
      controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(toTarget);
      controls.enableDamping = false;
      controls.dampingFactor = 0.08;
      controls.enablePan = false;
      controls.minDistance = 3;
      controls.maxDistance = 6;
      controls.minPolarAngle = Math.PI / 6;
      controls.maxPolarAngle = Math.PI / 1.9;
      controls.enabled = false;

      if (nextState === 'interior') {
        setLookFromDirection(interiorCamPos, toTarget);
        applyLook();
      } else if (nextState === 'doorway' || nextState === 'walk') {
        camera.lookAt(toTarget);
      } else if (nextState === 'screen') {
        controls.minDistance=0.05;
        controls.update();
        hooks.onEnterScreen();
      } else if (nextState === 'exterior') {

        camera.lookAt(toTarget);
        hooks.onEnterExterior(closingDoor ? toTarget : null);
      } else if (nextState === 'engine') {
        controls.minDistance=1.31;
        controls.maxDistance=4.35;
        controls.minPolarAngle=.35;
        controls.maxPolarAngle=1.22;
        controls.minAzimuthAngle=-1.13;
        controls.maxAzimuthAngle=1.13;
        controls.enabled=true;
        controls.update();
      } else if (nextState === 'freelook') {

        controls.minDistance = 3;
        controls.maxDistance = 6;
        controls.enabled = true;
        controls.update();
        armFreeLookIdleTimer();
      } else {
        controls.update();
      }

      requestAnimationFrame(() => { controls.enableDamping = true; });
    };
  }

  function updateTransition() {
    const t=THREE.MathUtils.clamp((performance.now()-transitionStartTime)/transitionDuration,0,1);
    const eased=ease(t);
    const travel=ease(Math.max(0,(t-delay)/(1-delay)));
    if(arc)arc.at(camera.position,travel);
    else if(transitionCurve)transitionCurve.getPointAt(travel,camera.position);
    else camera.position.lerpVectors(tweenStartPos,tweenEndPos,travel);
    controls.target.lerpVectors(tweenStartTarget,tweenEndTarget,eased);
    if(arc){
      camera.lookAt(controls.target);
      // Preserve any residual roll from the cinematic shot.
      if(t<.18)camera.quaternion.slerp(initialRotation,1-ease(t/.18));
    }else{
      camera.quaternion.slerpQuaternions(initialRotation,finalRotation,eased);
    }
    camera.fov=THREE.MathUtils.lerp(initialFov,destination==='walk'?63:45,eased);
    camera.updateProjectionMatrix();
    lens.uniforms.strength.value = THREE.MathUtils.lerp(tweenStartFisheye.strength, tweenEndFisheye.strength, travel);
    lens.uniforms.zoom.value = THREE.MathUtils.lerp(tweenStartFisheye.zoom, tweenEndFisheye.zoom, travel);
    if (t >= 1 && onTransitionFinish) {

      const finish = onTransitionFinish;
      onTransitionFinish = null;
      try {
        finish();
        if (import.meta.env?.DEV) console.log(`[transition] FINISHED -> ${camState} @ ${performance.now().toFixed(0)}ms`);
      } catch (err) {
        console.error('[transition] finish handler threw:', err);
        controls.enabled = false;
      }
    }
  }

  function pause(now){pausedAt=now;}
  function resumeFromHidden(now) {
    if(camState==='transitioning' && pausedAt!==null)transitionStartTime+=now-pausedAt;
    pausedAt=null;
    if (camState === 'freelook') armFreeLookIdleTimer();
  }

  function setHooks(newHooks) {
    hooks = { ...hooks, ...newHooks };
  }

  function onTransitionStart(fn) {
    transitionStartListeners.push(fn);
  }

  return {
    beginTransition,
    revealDash,
    hint(text){ if(hudHint) hudHint.textContent=text; },
    updateTransition,
    applyLook,
    getState: () => camState,
    getDestination: () => destination,
    getControls: () => controls,
    setHooks,
    onTransitionStart,
    pause,resumeFromHidden,
    setCalibrating,
    isCalibrating,
  };
}