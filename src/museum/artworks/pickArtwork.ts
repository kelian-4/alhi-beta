import * as THREE from 'three';
import type { Artwork } from './artworksData';

const PICKABLE = new Set(['canvas', 'frame', 'label']);
const raycaster = new THREE.Raycaster();

export type ArtworkPart = 'canvas' | 'frame' | 'label';

export function pickArtwork(pointer: THREE.Vector2, camera: THREE.Camera, root: THREE.Object3D): THREE.Object3D | null {
  return pickArtworkPart(pointer, camera, root)?.group ?? null;
}

export function pickArtworkPart(pointer: THREE.Vector2, camera: THREE.Camera, root: THREE.Object3D): { group: THREE.Object3D; part: ArtworkPart } | null {
  camera.updateMatrixWorld();
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObject(root, true).find((intersection) => PICKABLE.has(intersection.object.name));
  let node: THREE.Object3D | null = hit?.object ?? null;
  while (node && !node.userData.artwork) node = node.parent;
  return hit && node ? { group: node, part: hit.object.name as ArtworkPart } : null;
}

export function pointerFromEvent(event: MouseEvent, element: HTMLElement): THREE.Vector2 {
  const rect = element.getBoundingClientRect();
  return new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
}

export function artworkOf(object: THREE.Object3D): Artwork {
  return object.userData.artwork as Artwork;
}
