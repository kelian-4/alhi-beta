import * as THREE from 'three';
import type { PlacedLectern } from '../rooms/hallPlan';
import { createTextureCanvas } from '../utils/textureCanvas';
import { LECTERN_BASE, LECTERN_CAP, LECTERN_COLLIDER_HEIGHT, lecternParts } from './lecternParts';

export const BOOK_TOP = LECTERN_BASE.height + LECTERN_CAP.height;
export const BOOK_WIDTH = 0.56;
export const BOOK_YAW = 0.18;
const PLAQUE = { width: 0.36, height: 0.15, y: 0.6 };
const HIT = { width: 0.72, height: 0.34, depth: 0.58 };

export function periodOfBook(bookId: string): string {
  const cut = bookId.lastIndexOf('/');
  return cut < 0 ? bookId : bookId.slice(0, cut);
}

function plaqueTexture(period: string): THREE.CanvasTexture {
  const ctx = createTextureCanvas(512, 214);
  const gradient = ctx.createLinearGradient(0, 0, 512, 214);
  gradient.addColorStop(0, '#d8b86a');
  gradient.addColorStop(0.5, '#b99346');
  gradient.addColorStop(1, '#8f6f2f');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 512, 214);
  ctx.strokeStyle = 'rgba(58, 39, 17, 0.7)';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, 488, 190);
  ctx.fillStyle = '#3a2711';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 34px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText('ALI', 256, 60);
  ctx.font = '600 66px Georgia, "Times New Roman", serif';
  ctx.fillText(period, 256, 140, 450);
  const texture = new THREE.CanvasTexture(ctx.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createBookStand(placed: PlacedLectern): { root: THREE.Group; collider: THREE.Box3 } {
  const parts = lecternParts();
  const period = periodOfBook(placed.artwork.id);

  const root = new THREE.Group();
  root.name = `book-stand:${placed.artwork.id}`;
  root.position.set(placed.x, 0, placed.z);
  root.rotation.y = placed.rotY;
  root.userData.bookPeriod = period;
  root.add(new THREE.Mesh(parts.baseGeometry, parts.wood), new THREE.Mesh(parts.capGeometry, parts.wood));

  const own = new THREE.Group();
  own.name = 'book-own';

  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(PLAQUE.width, PLAQUE.height),
    new THREE.MeshBasicMaterial({ map: plaqueTexture(period) }),
  );
  plaque.name = 'plaque';
  plaque.position.set(0, PLAQUE.y, LECTERN_BASE.depth / 2 + 0.003);
  own.add(plaque);

  const hit = new THREE.Mesh(
    new THREE.BoxGeometry(HIT.width, HIT.height, HIT.depth),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  hit.name = 'book-hit';
  hit.position.set(0, BOOK_TOP + HIT.height / 2, 0);
  own.add(hit);

  root.add(own);
  root.userData.board = own;

  const { radius } = placed;
  const collider = new THREE.Box3(
    new THREE.Vector3(placed.x - radius, 0, placed.z - radius),
    new THREE.Vector3(placed.x + radius, LECTERN_COLLIDER_HEIGHT, placed.z + radius),
  );
  return { root, collider };
}

export function mountBook(root: THREE.Object3D, source: THREE.Object3D): THREE.Object3D {
  const model = source.clone(true);
  const before = new THREE.Box3().setFromObject(model);
  const width = before.max.x - before.min.x;
  if (width > 0) model.scale.multiplyScalar(BOOK_WIDTH / width);
  model.updateMatrixWorld(true);
  const after = new THREE.Box3().setFromObject(model);
  const center = after.getCenter(new THREE.Vector3());
  const holder = new THREE.Group();
  holder.name = 'book-model';
  holder.rotation.y = BOOK_YAW;
  model.position.set(-center.x, BOOK_TOP - after.min.y, -center.z);
  holder.add(model);
  root.add(holder);
  return holder;
}
