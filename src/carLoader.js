import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { setCarClipBox } from './clipGuard.js';

const HEADLIGHT_COLOR = 0x9FD3FF;

const CAR_URL = 'https://pub-f3421bbecaba465e83e033376eb8cdb2.r2.dev/models/car.glb?v=30d01643';

export function loadCar({ scene, manager, screenTexture, onLoaded, onError, onProgress }) {
  // The supplied model is uncompressed glTF and requires no Draco decoder.
  const loader = new GLTFLoader(manager);
  loader.loadAsync(CAR_URL, (e) => {
    const frac = e.total ? Math.min(e.loaded / e.total, 1) : 1 - Math.exp(-e.loaded / 8e6);
    if (onProgress) onProgress(frac);
  }).then((gltf) => {
    const carModel = gltf.scene;
    carModel.animations = gltf.animations;
    scene.add(carModel);

    carModel.updateMatrixWorld(true);
    setCarClipBox(new THREE.Box3().setFromObject(carModel));

    const screenMesh = carModel.getObjectByName('Object_189');
    if (screenMesh) {
      screenMesh.material = new THREE.MeshBasicMaterial({ map: screenTexture, side: THREE.DoubleSide });

      const uvAttr = screenMesh.geometry.attributes.uv;
      if (uvAttr) {
        let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
        for (let i = 0; i < uvAttr.count; i++) {
          const u = uvAttr.getX(i);
          const v = uvAttr.getY(i);
          if (u < minU) minU = u;
          if (u > maxU) maxU = u;
          if (v < minV) minV = v;
          if (v > maxV) maxV = v;
        }
        const spanU = maxU - minU || 1;
        const spanV = maxV - minV || 1;
        screenTexture.wrapS = THREE.RepeatWrapping;
        screenTexture.wrapT = THREE.RepeatWrapping;
        screenTexture.repeat.set(1 / spanU, 1 / spanV);
        screenTexture.offset.set(-minU / spanU, -minV / spanV);
      }

      const screenWorldPos = new THREE.Vector3();
      screenMesh.getWorldPosition(screenWorldPos);
      const screenSpillLight = new THREE.PointLight(0x6FD8FF, 0, 0.35, 2);
      screenSpillLight.position.copy(screenWorldPos);
      screenSpillLight.name='stereo-light';
      carModel.add(screenSpillLight);
    }

    const headlightGeo = () => new THREE.PointLight(HEADLIGHT_COLOR, 2, 8);
    const headlightL = headlightGeo();
    const headlightR = headlightGeo();
    headlightL.position.set(0.58, 0.53, 2.11);
    headlightR.position.set(-0.58, 0.53, 2.11);
    scene.add(headlightL, headlightR);

    onLoaded({ carModel, headlightL, headlightR });
  }).catch((err) => {
    console.error('[carLoader] failed to load car model:', err);
    if (onError) onError(err);
  });
}
