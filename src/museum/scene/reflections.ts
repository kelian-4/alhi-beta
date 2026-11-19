import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function createReflectionMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = new RoomEnvironment();
  const texture = pmrem.fromScene(environment, 0.04).texture;
  environment.dispose();
  pmrem.dispose();
  return texture;
}
