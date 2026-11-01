import type * as THREE from 'three';
import { frameWidthFor } from './createArtwork';
import { artworkOf } from './pickArtwork';

const SIDE_MARGIN = 0.5;

export function isNearArtwork(group: THREE.Object3D, position: THREE.Vector3, reach: number): boolean {
  const artwork = artworkOf(group);
  const local = group.worldToLocal(position.clone());
  const halfWidth = artwork.width / 2 + frameWidthFor(artwork) + SIDE_MARGIN;
  return local.z <= reach && Math.abs(local.x) <= halfWidth;
}
