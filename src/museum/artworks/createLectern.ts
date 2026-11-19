import * as THREE from 'three';
import type { PlacedLectern } from '../rooms/hallPlan';
import { CANVAS_OFFSET, createFrameGeometry, frameWidthFor, setArtworkTexture } from './createArtwork';
import { createBookStand } from './createBookStand';
import { LECTERN_COLLIDER_HEIGHT, lecternParts } from './lecternParts';
import { createPageTexture } from './pageTexture';

const SLOPE = THREE.MathUtils.degToRad(25);
const BOARD_HEIGHT = 1.08;
const BOARD_DEPTH = 0.04;

export function createLectern(
  placed: PlacedLectern,
  context: { frameMaterial: THREE.Material; maxAnisotropy: number },
): { root: THREE.Group; collider: THREE.Box3 } {
  const { artwork } = placed;
  if (artwork.role === 'book') return createBookStand(placed);
  const parts = lecternParts();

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
    new THREE.Vector3(placed.x + radius, LECTERN_COLLIDER_HEIGHT, placed.z + radius),
  );
  return { root, collider };
}
