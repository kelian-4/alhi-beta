import * as THREE from 'three';
import type { PlacedLectern } from '../rooms/hallPlan';
import { CANVAS_OFFSET, createFrameGeometry, frameWidthFor, markShared, setArtworkTexture } from './createArtwork';
import { createPageTexture } from './pageTexture';

const SLOPE = THREE.MathUtils.degToRad(25);
const BASE = { width: 0.5, depth: 0.4, height: 0.9 };
const CAP = { width: 0.62, depth: 0.5, height: 0.06 };
const BOARD_HEIGHT = 1.08;
const BOARD_DEPTH = 0.04;
const COLLIDER_HEIGHT = 1.3;

let wood: THREE.Material | null = null;
let baseGeometry: THREE.BufferGeometry | null = null;
let capGeometry: THREE.BufferGeometry | null = null;

function shared() {
  wood ??= markShared(new THREE.MeshStandardMaterial({ color: 0x5a3b24, roughness: 0.6 }));
  baseGeometry ??= markShared(new THREE.BoxGeometry(BASE.width, BASE.height, BASE.depth).translate(0, BASE.height / 2, 0));
  capGeometry ??= markShared(new THREE.BoxGeometry(CAP.width, CAP.height, CAP.depth).translate(0, BASE.height + CAP.height / 2, 0));
  return { wood, baseGeometry, capGeometry };
}

export function createLectern(
  placed: PlacedLectern,
  context: { frameMaterial: THREE.Material; maxAnisotropy: number },
): { root: THREE.Group; collider: THREE.Box3 } {
  const { artwork } = placed;
  const parts = shared();

  const root = new THREE.Group();
  root.name = `lectern:${artwork.id}`;
  root.position.set(placed.x, 0, placed.z);
  root.rotation.y = placed.rotY;
  root.add(new THREE.Mesh(parts.baseGeometry, parts.wood), new THREE.Mesh(parts.capGeometry, parts.wood));

  const board = new THREE.Group();
  board.name = `artwork:${artwork.id}`;
  board.userData.artwork = artwork;
  board.position.set(0, BOARD_HEIGHT, 0);
  board.rotation.x = -(Math.PI / 2 - SLOPE);

  const canvas = new THREE.Mesh(
    new THREE.PlaneGeometry(artwork.width, artwork.height),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  canvas.name = 'canvas';
  canvas.position.z = CANVAS_OFFSET;
  board.add(canvas);

  const frame = new THREE.Mesh(createFrameGeometry(artwork.width, artwork.height, frameWidthFor(artwork)), context.frameMaterial);
  frame.name = 'frame';
  board.add(frame);

  const slab = new THREE.Mesh(new THREE.BoxGeometry(artwork.width + 0.1, artwork.height + 0.1, BOARD_DEPTH), parts.wood);
  slab.position.z = -BOARD_DEPTH / 2 - 0.012;
  board.add(slab);

  setArtworkTexture(board, createPageTexture(artwork, context.maxAnisotropy));
  root.add(board);
  root.userData.board = board;

  const { radius } = placed;
  const collider = new THREE.Box3(
    new THREE.Vector3(placed.x - radius, 0, placed.z - radius),
    new THREE.Vector3(placed.x + radius, COLLIDER_HEIGHT, placed.z + radius),
  );
  return { root, collider };
}
