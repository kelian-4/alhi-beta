import * as THREE from 'three';
import { markShared } from './createArtwork';

export const LECTERN_BASE = { width: 0.5, depth: 0.4, height: 0.9 };
export const LECTERN_CAP = { width: 0.62, depth: 0.5, height: 0.06 };
export const LECTERN_COLLIDER_HEIGHT = 1.3;

let wood: THREE.Material | null = null;
let baseGeometry: THREE.BufferGeometry | null = null;
let capGeometry: THREE.BufferGeometry | null = null;

export function lecternParts() {
  wood ??= markShared(new THREE.MeshStandardMaterial({ color: 0x5a3b24, roughness: 0.6 }));
  baseGeometry ??= markShared(new THREE.BoxGeometry(LECTERN_BASE.width, LECTERN_BASE.height, LECTERN_BASE.depth).translate(0, LECTERN_BASE.height / 2, 0));
  capGeometry ??= markShared(new THREE.BoxGeometry(LECTERN_CAP.width, LECTERN_CAP.height, LECTERN_CAP.depth).translate(0, LECTERN_BASE.height + LECTERN_CAP.height / 2, 0));
  return { wood, baseGeometry, capGeometry };
}
