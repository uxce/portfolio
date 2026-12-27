import * as THREE from 'three';
import { createLensDistortion } from './lensDistortion.js';
import { INTRO_CAM_POS, INTRO_CAM_TARGET } from './positions.js';

export function createSceneSetup() {
  const screenFrame = document.getElementById('screenFrame');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0806);

  const camera = new THREE.PerspectiveCamera(45, screenFrame.clientWidth / screenFrame.clientHeight, 0.1, 1000);

  camera.position.copy(INTRO_CAM_POS);
  camera.lookAt(INTRO_CAM_TARGET);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(screenFrame.clientWidth, screenFrame.clientHeight,false);
  screenFrame.appendChild(renderer.domElement);

  const lens = createLensDistortion(renderer, scene, camera, screenFrame.clientWidth, screenFrame.clientHeight);

  scene.add(new THREE.AmbientLight(0xffffff, 0.85));
  const dirLight = new THREE.DirectionalLight(0xffffff, 1.35);
  dirLight.position.set(5, 10, 5);
  scene.add(dirLight);

  // CSS interpolates the frame. Change the projection every frame but keep
  // the render targets allocated until the animation settles. Resizing the
  // canvas after drawing can present a cleared buffer for one frame.
  let width=screenFrame.clientWidth,height=screenFrame.clientHeight,lastChange=0;
  function syncFrame(now){
    const w=screenFrame.clientWidth,h=screenFrame.clientHeight;
    if(!w||!h)return;
    if(width!==w||height!==h){
      width=w;height=h;lastChange=now;
      camera.aspect=w/h;
      camera.updateProjectionMatrix();
    }
    if(now-lastChange>80 && (renderer.domElement.width!==w||renderer.domElement.height!==h)){
      renderer.setSize(w,h,false);
      lens.setSize(w,h);
    }
  }
  // Match the composer's color space. Restore the target before yielding so
  // the current scene can keep rendering while the rear coupe compiles.
  function prepareMaterials(root = scene) {
    const previous = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(lens.composer.readBuffer);
      return renderer.compileAsync(root, camera, scene);
    } finally {
      renderer.setRenderTarget(previous);
    }
  }
  return { scene, camera, renderer, lens, screenFrame, syncFrame, prepareMaterials };
}
