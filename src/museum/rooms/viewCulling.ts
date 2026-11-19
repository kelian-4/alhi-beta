import * as THREE from 'three';
import type { RoomBounds } from '../scene/Room';

const projection = new THREE.Matrix4();
const widened = new THREE.PerspectiveCamera();

export function viewFrustum(camera: THREE.PerspectiveCamera, widen = 1.3, target = new THREE.Frustum()): THREE.Frustum {
  widened.fov = Math.min(150, camera.fov * widen);
  widened.aspect = camera.aspect;
  widened.near = camera.near;
  widened.far = camera.far;
  widened.updateProjectionMatrix();
  camera.updateMatrixWorld();
  widened.matrixWorld.copy(camera.matrixWorld);
  widened.matrixWorldInverse.copy(camera.matrixWorldInverse);
  projection.multiplyMatrices(widened.projectionMatrix, widened.matrixWorldInverse);
  return target.setFromProjectionMatrix(projection);
}

export function roomBox(bounds: RoomBounds, height: number, margin = 0.2): THREE.Box3 {
  return new THREE.Box3(
    new THREE.Vector3(bounds.west - margin, 0, bounds.north - margin),
    new THREE.Vector3(bounds.east + margin, height, bounds.south + margin),
  );
}

export function seenBy(frustum: THREE.Frustum, boxes: readonly THREE.Box3[]): boolean[] {
  return boxes.map((box) => frustum.intersectsBox(box));
}
