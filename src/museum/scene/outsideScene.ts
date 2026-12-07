import * as THREE from 'three';
import { OUTSIDE } from '../data/outside';
import { GRASS_Y, PLAZA_Y, type BoxKind, type OutsidePlan } from '../rooms/outsidePlan';
import { seededRandom } from '../utils/random';
import { createTextureCanvas } from '../utils/textureCanvas';
import { buildDecor } from './decor';
import { naturalize, type Naturalized } from './naturalize';

const ROAD_COLOR = 0x4a4a4c;
const SLAB_SIZE = 3;

export interface OutsideScene {
  group: THREE.Group;
  dispose(): void;
}

function stoneTexture(): THREE.CanvasTexture {
  const size = 256;
  const ctx = createTextureCanvas(size, size);
  const random = seededRandom(7);
  ctx.fillStyle = '#cdbf9f';
  ctx.fillRect(0, 0, size, size);
  const cell = size / 2;
  for (let row = 0; row < 2; row++) {
    for (let column = 0; column < 2; column++) {
      const shade = 0.93 + random() * 0.1;
      ctx.fillStyle = `rgb(${Math.round(205 * shade)}, ${Math.round(191 * shade)}, ${Math.round(159 * shade)})`;
      ctx.fillRect(column * cell + 2, row * cell + 2, cell - 4, cell - 4);
    }
  }
  for (let speck = 0; speck < 500; speck++) {
    ctx.fillStyle = `rgba(90, 76, 52, ${0.04 + random() * 0.08})`;
    ctx.fillRect(random() * size, random() * size, 1 + random() * 2, 1 + random() * 2);
  }
  const texture = new THREE.CanvasTexture(ctx.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function signTexture(text: string): THREE.CanvasTexture {
  const ctx = createTextureCanvas(1100, 200);
  ctx.fillStyle = '#1f3b2c';
  ctx.fillRect(0, 0, 1100, 200);
  ctx.strokeStyle = '#d9b86a';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 1080, 180);
  ctx.fillStyle = '#ecd48f';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 70px Georgia, "Times New Roman", serif';
  const cut = text.indexOf(' ', Math.floor(text.length / 3));
  ctx.fillText(text.slice(0, cut), 550, 68, 1000);
  ctx.fillText(text.slice(cut + 1), 550, 138, 1000);
  const texture = new THREE.CanvasTexture(ctx.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createOutsideScene(plan: OutsidePlan, assets: { modelsBase: string; environment?: THREE.Texture }): OutsideScene {
  const group = new THREE.Group();
  group.name = 'parvis';
  const own = new THREE.Group();
  const models = new THREE.Group();
  group.add(own, models);
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  let disposed = false;

  const track = <T extends THREE.Material>(material: T): T => {
    materials.push(material);
    return material;
  };

  const flat = (minX: number, maxX: number, minZ: number, maxZ: number, y: number, material: THREE.Material, repeat = 0): void => {
    const geometry = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ);
    if (repeat > 0) {
      const uv = geometry.attributes.uv;
      for (let index = 0; index < uv.count; index++) uv.setXY(index, (uv.getX(index) * (maxX - minX)) / repeat, (uv.getY(index) * (maxZ - minZ)) / repeat);
    }
    geometry.rotateX(-Math.PI / 2);
    geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set((minX + maxX) / 2, y, (minZ + maxZ) / 2);
    mesh.receiveShadow = false;
    own.add(mesh);
  };

  const { grass, plaza, road } = plan;
  flat(grass.minX, grass.maxX, grass.minZ, grass.maxZ, GRASS_Y, track(new THREE.MeshBasicMaterial({ color: OUTSIDE.ground, fog: false })));
  const stone = stoneTexture();
  textures.push(stone);
  flat(plaza.minX, plaza.maxX, plaza.minZ, plaza.maxZ, PLAZA_Y + 0.005, track(new THREE.MeshBasicMaterial({ map: stone, fog: false })), SLAB_SIZE);
  flat(road.minX, road.maxX, road.minZ, road.maxZ, GRASS_Y + 0.01, track(new THREE.MeshBasicMaterial({ color: ROAD_COLOR, fog: false })));

  const kinds: Record<BoxKind, THREE.MeshStandardMaterial> = {
    stone: track(new THREE.MeshStandardMaterial({ color: 0xcfc3a6, roughness: 0.9, envMap: assets.environment ?? null, envMapIntensity: 0.9 })),
    step: track(new THREE.MeshStandardMaterial({ color: 0xbdb08f, roughness: 0.9, envMap: assets.environment ?? null, envMapIntensity: 0.9 })),
    dark: track(new THREE.MeshStandardMaterial({ color: 0x6b5a48, roughness: 0.85, envMap: assets.environment ?? null, envMapIntensity: 0.9 })),
  };
  for (const box of plan.boxes) {
    const geometry = new THREE.BoxGeometry(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]);
    geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, kinds[box.kind]);
    mesh.name = box.name;
    mesh.position.set((box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2);
    own.add(mesh);
  }

  const sign = plan.sign;
  const texture = signTexture(sign.text);
  textures.push(texture);
  const signMaterial = track(new THREE.MeshBasicMaterial({ map: texture, fog: false }));
  const backing = new THREE.BoxGeometry(sign.width, sign.height, 0.08);
  geometries.push(backing);
  const board = new THREE.Mesh(backing, kinds.dark);
  board.position.set(sign.x, sign.y, sign.z);
  board.name = 'panneau';
  own.add(board);
  for (const side of [-1, 1]) {
    const face = new THREE.PlaneGeometry(sign.width - 0.08, sign.height - 0.08);
    geometries.push(face);
    const mesh = new THREE.Mesh(face, signMaterial);
    mesh.position.set(sign.x, sign.y, sign.z + side * 0.045);
    if (side === -1) mesh.rotation.y = Math.PI;
    own.add(mesh);
  }

  let natural: Naturalized | null = null;
  buildDecor(plan.items, assets.modelsBase, assets.environment)
    .then((built) => {
      if (disposed) return;
      natural = naturalize(built.group);
      models.add(built.group);
    })
    .catch((error: unknown) => {
      console.error('Parvis : un modèle n’a pas pu être chargé', error);
    });

  return {
    group,
    dispose() {
      disposed = true;
      group.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      for (const texture of textures) texture.dispose();
      natural?.dispose();
    },
  };
}
