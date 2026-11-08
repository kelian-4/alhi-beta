import * as THREE from 'three';
import { isDecor, type Artwork } from './artworksData';

const PICKABLE = new Set(['canvas', 'frame', 'label']);
const raycaster = new THREE.Raycaster();

export type ArtworkPart = 'canvas' | 'frame' | 'label';

export function pickArtwork(pointer: THREE.Vector2, camera: THREE.Camera, root: THREE.Object3D): THREE.Object3D | null {
  return pickArtworkPart(pointer, camera, root)?.group ?? null;
}

export function pickArtworkPart(pointer: THREE.Vector2, camera: THREE.Camera, root: THREE.Object3D): { group: THREE.Object3D; part: ArtworkPart } | null {
  camera.updateMatrixWorld();
  raycaster.setFromCamera(pointer, camera);
  for (const hit of raycaster.intersectObject(root, true)) {
    if (!PICKABLE.has(hit.object.name)) continue;
    let node: THREE.Object3D | null = hit.object;
    while (node && !node.userData.artwork) node = node.parent;
    if (node && !isDecor(node.userData.artwork as Artwork)) return { group: node, part: hit.object.name as ArtworkPart };
  }
  return null;
}

export function pickBook(pointer: THREE.Vector2, camera: THREE.Camera, root: THREE.Object3D): { period: string; distance: number } | null {
  camera.updateMatrixWorld();
  raycaster.setFromCamera(pointer, camera);
  const [hit] = raycaster.intersectObject(root, true);
  let node: THREE.Object3D | null = hit?.object ?? null;
  while (node && node.userData.bookPeriod === undefined) node = node.parent;
  return hit && node ? { period: node.userData.bookPeriod as string, distance: hit.distance } : null;
}

export function pointerFromEvent(event: MouseEvent, element: HTMLElement): THREE.Vector2 {
  const rect = element.getBoundingClientRect();
  return new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
}

export function artworkOf(object: THREE.Object3D): Artwork {
  return object.userData.artwork as Artwork;
}
