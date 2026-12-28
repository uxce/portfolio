import {createCredentials} from './credentials.js';
import { createProfec } from './profec.js';
import { createHood } from './kouki.js';
import { ignitionCycle } from './ignitionCycle.js';
import { createDashControls,controlAt } from './dashControls.js';
import { playerState } from './musicPlayer.js';
import * as THREE from 'three';
import { createRoofLights } from './roofLights.js';
import { createDriverDoor } from './driverDoor.js';
import { fitKey } from './ignition.js';
import { createCabinSounds } from './cabinSounds.js';
import { createExhaust } from './exhaust.js';
import { HERO_SHOTS } from './heroLoop.js';
import { interiorCamPos, screenCamPos, screenCamTarget, FREE_LOOK_TARGET } from './positions.js';

const keyView=new THREE.Vector3(-.451,.685,.516);
const doorTarget=new THREE.Vector3(-.91,.685,-.066);
const opening=new THREE.Box3(new THREE.Vector3(-.9,.25,-.43),new THREE.Vector3(-.58,1.13,.49));
const handle=new THREE.Box3(new THREE.Vector3(-.755,.661,.116),new THREE.Vector3(-.623,.758,.291));
const rocker=new THREE.Box3(new THREE.Vector3(-.711,.512,.146),new THREE.Vector3(-.607,.58,.305));
function doorControl(hit){
  if(!hit?.object.name.startsWith('driver-panel-'))return;
  if(handle.containsPoint(hit.point))return 'handle';
  if(rocker.containsPoint(hit.point))return 'window';
}
const offHint='Click the key for accessory power · Drag to look around · Door handle to exit';
const onHint='R rev · W window · Key to stop · Handle to step out';

export function createCarInteraction({camera, renderer, cameraRig, screenOS, musicPlayer, exteriorOverlay, resumeViewer, carEffects, stereo}) {
  const raycaster=new THREE.Raycaster(), pointer=new THREE.Vector2();
  const canvas=renderer.domElement;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sound=createCabinSounds();
  const credentials=createCredentials();
  let frames=[],parked=null,updateExhaust;
  const bounds=new THREE.Box3();
  function obstructed(hit){
    if(!parked||!raycaster.ray.intersectsBox(bounds))return false;
    const cover=raycaster.intersectObject(parked,true)[0];
    return cover&&(!hit||cover.distance<hit.distance);
  }
  function frameHit(){
    if(!frames.length)return;
    const candidate=raycaster.intersectObjects(frames,false)[0];
    if(!candidate||obstructed(candidate))return;
    const nearer=raycaster.intersectObject(carModel,true)[0];
    if(!nearer || candidate.distance<nearer.distance)return candidate;
  }
  // Keep the shorter, quieter contacts for screen controls. Listen for completed
  // activations only, including keyboard clicks on dynamically created buttons.
  let softTap=0;
  function button(volume){
    sound.unlock();
    sound.play('soft'+softTap,volume);
    softTap=(softTap+1)%3;
  }
  const uiButtons='button, [role="button"], .sb-nav-item, .os-tab, .mp-track-item, .ext-card, .resume-btn, .pl-close, .pl-prev, .pl-next';
  globalThis.document?.addEventListener?.('click',e=>{
    const el=e.target?.closest?.(uiButtons);
    if(el && !el.disabled && el.getAttribute('aria-disabled')!=='true')button(.105);
  },true);
  let dash,openingDoor=false,autoDome=false,hold=null,hintEnd=0;
  let footwell, profec, hood, carModel, roofLights, door, key, spill, started=null;
  let down=null, closeAt=null, thudAt=null, latchAt=null;
  function setCarModel(model) {
    carModel=model;
    updateExhaust=createExhaust(model,reduced);
    profec=createProfec(model);
    footwell=new THREE.PointLight(0xffd5a0,0,.82,1.55);
    footwell.position.set(-.422,.562,.185);
    footwell.name='driver-courtesy';model.add(footwell);
    hood=createHood(model,reduced);
    door=createDriverDoor(model,reduced);
    key=fitKey(model,reduced);
    roofLights=createRoofLights(model,reduced);
    dash=createDashControls(model,sound);
    spill=model.getObjectByName('stereo-light');
  }
  function hint(){
    return {off:offHint,accessory:'ACC · Hold key to start · O to turn off · Esc to step out',
      cranking:'Keep holding until the engine catches',running:onHint}[cycle.state];
  }
  const cycle=ignitionCycle((state,previous,now)=>{
    key.turn(state,now);
    carEffects?.setPhase?.(state,now);
    hintEnd=0;
    if(state==='accessory' && previous==='off'){
      started=now;
      sound.unlock();
      sound.play('click',.31);sound.play('chime',.26);
      stereo?.setPower(true,now);
    }else if(state==='accessory'){
      sound.abort(now);
    }else if(state==='cranking'){
      sound.crank(now);
    }else if(state==='running'){
      sound.catchEngine(now);
      if(!reduced)cameraRig.revealDash?.();
    }else{
      started=null;
      sound.stop();
      stereo?.setPower(false,now);
      musicPlayer.pause?.();
      if(spill)spill.intensity=0;
    }
    if(cameraRig.getState()==='interior')cameraRig.hint?.(hint());
  });
  function cancel(){
    hold=null;down=null;cycle.cancel(performance.now());
  }
  function pressKey(source){
    if(hold!==null)return;
    sound.unlock();
    if(cycle.state==='accessory'){
      hold=source;cycle.begin(performance.now());
    }else cycle.click(performance.now());
  }
  function release(source){
    if(hold!==source)return;
    hold=null;cycle.release(performance.now());
  }
  function action(name){
    sound.unlock();
    const now=performance.now();
    const message=dash.press(name,cycle.powered,now);
    cameraRig.hint?.(message);
    hintEnd=now+2100;
  }
  function courtesy(open,now){
    if(open && !roofLights.isOn('dome')){
      roofLights.toggle('dome',now);autoDome=true;
    } else if(!open && autoDome){
      if(roofLights.isOn('dome'))roofLights.toggle('dome',now);
      autoDome=false;
    }
  }
  cameraRig.onTransitionStart((next,from)=>{
    canvas.style.cursor='';
    cancel();
    if(!door) return;
    const now=performance.now();
    hood?.move(next==='engine',now);
    openingDoor=next==='doorway';
    if(next==='exterior'||next==='freelook'){
      if(door.level>0 || from==='doorway') {
        door.move(false,now);
        thudAt=now+(reduced?0:545);
      }
      latchAt=closeAt=null;
    } else if(next==='screen' && from==='doorway') {
      door.move(false,now);
      latchAt=closeAt=thudAt=null;
    }
  });
  function inspect(){
    const target=new THREE.Vector3(0,.707,1.47);
    const distance=Math.max(1,Math.min(1.95,.95/camera.aspect));
    const pos=new THREE.Vector3(.44,1.43,1.74).multiplyScalar(distance).add(target);
    cameraRig.beginTransition(pos,target,'engine',{duration:1450});
  }
  function closeHood(){
    const first=HERO_SHOTS[0];
    cameraRig.beginTransition(first.startPos,first.startTarget,'exterior',{
      duration:reduced?1:1080
    });
  }
  function showDoor(){
    const now=performance.now();
    sound.unlock();
    const steppingOut=cameraRig.getState()==='interior';
    const distance=Math.max(1, .77/Math.max(.32,camera.aspect));
    const pos=new THREE.Vector3(-2.97,1.19,-1.45).sub(doorTarget).multiplyScalar(distance).add(doorTarget);
    cameraRig.beginTransition(pos,doorTarget,'doorway',{
      duration:steppingOut?1850:1550,delay:steppingOut ? .20 : 0
    });
    closeAt=thudAt=null;
    latchAt=now+(reduced?0:112);
    door.move(true,now,steppingOut?50:225);
    courtesy(true,now);
  }
  function enter(){
    const now=performance.now();
    cameraRig.beginTransition(interiorCamPos,keyView,'interior',{
      duration:1750
    });
    closeAt=now+(reduced?0:1260);
    thudAt=closeAt+(reduced?0:280);
    cameraRig.hint?.(hint());
  }
  function windowSwitch(){
    if(cycle.powered && cycle.state!=='cranking'){
      sound.unlock();sound.play('click',.16);
      cameraRig.hint?.(door.toggleWindow(performance.now())?'Window down · W to raise':'Window up · W to lower');
    }else cameraRig.hint?.('Turn the key for window power');
    hintEnd=performance.now()+1750;
  }
  function leave(){
    const shot=HERO_SHOTS[0];
    cameraRig.beginTransition(shot.startPos,shot.startTarget,'exterior',{
      duration:1550
    });
  }
  function aim(e) {
    const rect=canvas.getBoundingClientRect();
    pointer.set(((e.clientX-rect.left)/rect.width)*2-1,1-((e.clientY-rect.top)/rect.height)*2);
    const state=cameraRig.getState();
    if(state==='exterior'||state==='freelook') pointer.multiplyScalar((1+.30*pointer.lengthSq())/1.12);
    raycaster.setFromCamera(pointer,camera);
  }
  canvas.addEventListener('pointermove',e=>{
    if(hold!==null && down && Math.hypot(e.clientX-down.x,e.clientY-down.y)>12)cancel();
    if(!carModel || e.pointerType==='touch') return;
    const state=cameraRig.getState();
    if(state==='doorway'){canvas.style.cursor='pointer';return;}
    if(hood && ['engine','exterior','freelook','walk'].includes(state)){
      if(e.buttons){canvas.style.cursor='';return;}
      aim(e);
      const hit=raycaster.intersectObject(carModel.getObjectByName('Hood_hinge'),true)[0];
      canvas.style.cursor=(hit&&!obstructed(hit))||frameHit()?'pointer':'';
      return;
    }
    if(state!=='interior') return;
    aim(e);
    const ray=raycaster.ray;
    const panel=ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,-.255,1),-.331),new THREE.Vector3());
    const hit=!e.buttons?raycaster.intersectObjects([carModel.getObjectByName('driver-hinge'),carModel.getObjectByName('GReddy-Profec')],true)[0]:null;
    canvas.style.cursor=!e.buttons && (key.pointsAt(ray)||roofLights.pointsAtLamp(ray)||doorControl(hit)||hit?.object.name==='profec-part'||(panel&&controlAt(panel)))?'pointer':'';
  });
  canvas.addEventListener('pointerdown',e=>{
    if(e.isPrimary===false || e.button>0)return;
    down={x:e.clientX,y:e.clientY};
    if(carModel && cameraRig.getState()==='interior' && cycle.state==='accessory'){
      aim(e);
      if(key.pointsAt(raycaster.ray)){
        down.consumed=true;
        canvas.setPointerCapture?.(e.pointerId);
        pressKey(e.pointerId??'pointer');
      }
    }
  });
  canvas.addEventListener('contextmenu',e=>{if(hold!==null)e.preventDefault();});
  canvas.addEventListener('pointercancel',cancel);
  canvas.addEventListener('lostpointercapture',e=>{if(hold===e.pointerId)cancel();});
  window.addEventListener('pointerup',e=>release(e.pointerId??'pointer'));
  window.addEventListener('keyup',e=>{if(e.key.toLowerCase()==='i')release('keyboard');});
  window.addEventListener('blur',cancel);
  globalThis.document?.addEventListener?.('visibilitychange',()=>{
    if(document.hidden)cancel();
    sound.mute(document.hidden);
  });
  canvas.addEventListener('click',e=>{
    const state=cameraRig.getState(), p=down;
    down=null;
    if(!carModel||state==='transitioning'||!p||p.consumed||Math.hypot(e.clientX-p.x,e.clientY-p.y)>6) return;
    aim(e);
    if(['exterior','freelook','walk','doorway','engine'].includes(state)){
      const frame=frameHit();
      if(frame){credentials.open(frame.object.userData.credential);return;}
    }
    if(state==='interior' && key.pointsAt(raycaster.ray)){
      if(cycle.state!=='accessory')pressKey('click');return;
    }
    const hit=raycaster.intersectObject(carModel,true)[0];
    if(['walk','exterior','freelook'].includes(state)&&obstructed(hit))return;
    if(state==='engine'){
      if(!hit || hood.hit(hit.object))closeHood();
      return;
    }
    if(state==='doorway') {
      if(hit||raycaster.ray.intersectsBox(opening)) enter();
      else leave();
    } else if(state==='exterior'||state==='freelook'||state==='walk') {
      if(hit && hood?.hit(hit.object)){inspect();return;}
      if(hit && carEffects.clickHeadlight(hit.point)){button(.18);return;}
      if(hit) showDoor();
      else if(state==='walk')return;
      else if(state==='exterior'){
        const offset=camera.position.clone().sub(FREE_LOOK_TARGET);
        const polar=new THREE.Spherical().setFromVector3(offset);
        polar.radius=THREE.MathUtils.clamp(polar.radius,3,6);
        polar.phi=THREE.MathUtils.clamp(polar.phi,Math.PI/6,Math.PI/1.9);
        cameraRig.beginTransition(offset.setFromSpherical(polar).add(FREE_LOOK_TARGET),FREE_LOOK_TARGET,'freelook',{duration:850});
      }
      else leave();
    } else if(state==='interior') {
      if(!hit){showDoor();return;}
      const lamp=roofLights.identify(hit);
      if(lamp){button(.215);if(lamp==='dome')autoDome=false;roofLights.toggle(lamp);return;}
      if(cycle.state==='running' && ['Object_198','Object_177'].includes(hit.object.name)){
        sound.rev();return;
      }
      const control=controlAt(hit.point);
      if(control){action(control);return;}
      const name=hit.object.name;
      if(name==='profec-part'){
        cameraRig.hint?.(cycle.powered?'Profec · '+profec.toggle():'Turn the key for boost display');
        hintEnd=performance.now()+1600;return;
      }
      if(doorControl(hit)==='window'){windowSwitch();return;}
      if(doorControl(hit)==='handle'){
        showDoor();
        return;
      }
      if(['Object_127','Object_79','Object_189'].includes(name)){
        cameraRig.beginTransition(screenCamPos,screenCamTarget,'screen');
      } else if(name.startsWith('Object_317')){
        if(!['Object_317','Object_317001','Object_317002'].includes(name))return;
        button(.19);
        if(started===null){cameraRig.hint?.('Turn the key beside the wheel to power the radio');return;}
        if(name==='Object_317') musicPlayer.togglePlay();
        else if(name==='Object_317001') musicPlayer.prevTrack();
        else if(name==='Object_317002') musicPlayer.nextTrack();
      }
    }
  });
  window.addEventListener('keydown',e=>{
    if(credentials.visible)return;
    if(e.repeat || !carModel || e.ctrlKey || e.metaKey || e.altKey) return;
    const state=cameraRig.getState();
    if(resumeViewer?.isOpen()){if(e.key==='Escape')resumeViewer.close();return;}
    if(exteriorOverlay?.isOpen()){if(e.key==='Escape')exteriorOverlay.close();return;}
    if(e.key==='Escape'){
      if(state==='engine')closeHood();
      else if(state==='screen')screenOS.closeScreen();
      else if(state==='interior')showDoor();
      else if(['freelook','doorway'].includes(state))leave();
      return;
    }
    if(e.target?.closest?.('input,button,a,select,textarea,[contenteditable]'))return;
    if(e.key.toLowerCase()==='k' && ['exterior','freelook','walk','doorway'].includes(state)){
      credentials.open();return;
    }
    if(hood && e.key.toLowerCase()==='b'){
      if(state==='engine')closeHood();
      else if(['exterior','freelook','walk'].includes(state))inspect();
    }
    if(e.key==='Enter' && state==='doorway') enter();
    else if(state==='interior' && cycle.state==='accessory' && e.key.toLowerCase()==='o')cycle.off(performance.now());
    else if(e.key.toLowerCase()==='i' && state==='interior')pressKey('keyboard');
    else if(state==='interior' && e.key.toLowerCase()==='w')windowSwitch();
    else if(state==='interior' && e.key.toLowerCase()==='r')sound.rev();
    else if(state==='interior' && e.key.toLowerCase()==='h')action('hazard');
    else if(state==='interior' && e.key.toLowerCase()==='f')action('fan');
    else if(state==='interior' && ['+','=','-'].includes(e.key))action(e.key==='-'?'cooler':'warmer');
  });
  let previousState;
  function update(now) {
    if(!carModel)return;
    const state=cameraRig.getState();
    if(state==='engine') cameraRig.getControls().update();
    hood?.update(now);
    cycle.update(now);
    if(state==='interior' && (previousState!==state || (hintEnd && now>hintEnd))){
      cameraRig.hint?.(hint());hintEnd=0;
    }
    previousState=state;
    if(latchAt!==null && now>=latchAt){if(now-latchAt<500)sound.play('latch',.48);latchAt=null;}
    if(closeAt!==null && now>=closeAt){door.move(false,closeAt);closeAt=null;}
    if(thudAt!==null && now>=thudAt){if(now-thudAt<500)sound.play('close',.61);thudAt=null;}
    door.update(now);
    if(autoDome && door.level===0 && !openingDoor) courtesy(false,now);
    key.update(now);
    dash.update(now);
    carEffects?.setClimate?.(dash.settings);
    const engine=cycle.state;
    const revTime=sound.update(now,cycle.powered && engine!=='cranking'?dash.settings.fan:0,playerState.playing,camera);
    updateExhaust?.(now,engine==='running',revTime);
    footwell.intensity=door.level*(cycle.powered ? .46 : .15);
    profec.update(cycle.powered,engine==='running',revTime,now);
    carEffects?.setRev?.(revTime);
    roofLights.update(now);
    if(spill && started!==null) spill.intensity=(engine==='cranking' ? .24 : .6)*(reduced?1:THREE.MathUtils.smoothstep(now-started,440,2500));
  }
  return {preloadEngine:sound.preloadEngine,setFrames(list,coupe){frames=list;parked=coupe;if(coupe)bounds.setFromObject(coupe);},setCarModel,update,get phase(){return cycle.state;},get settings(){return dash.settings;}};
}
