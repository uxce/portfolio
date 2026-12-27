import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { carURL } from './models.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { setCarClipBox } from './clipGuard.js';

const HEADLIGHT_COLOR = 0x9FD3FF;

export async function loadCar({ scene, manager, screenTexture, onProgress }) {
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(carURL, onProgress);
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

  return { carModel, headlightL, headlightR };
}
