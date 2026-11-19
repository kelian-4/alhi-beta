import * as THREE from 'three';
import { OUTSIDE } from '../data/outside';

export function createOutside(url: string, center: THREE.Vector3): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(OUTSIDE.radius, 48, 24);
  geometry.scale(-1, 1, 1);
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, depthWrite: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'outside';
  mesh.position.copy(center);
  mesh.rotation.y = OUTSIDE.yaw;
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  new THREE.TextureLoader().load(url, (texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    material.map = texture;
    material.needsUpdate = true;
  });
  return mesh;
}
