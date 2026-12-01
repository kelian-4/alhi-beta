import * as THREE from 'three';
import { leatherCanvas, pageEdgeCanvas, spineCanvas } from '../../lib/cover-art.mjs';
import { FRONT_Z, planCaseRows } from '../../lib/shelf-books.mjs';
import {
  LAMP_HEIGHT,
  type LibraryBox,
  type LibraryKind,
  type LibraryPlan,
  type ReadingRoomPlan,
} from '../rooms/libraryPlan';
import { createTextureCanvas } from '../utils/textureCanvas';
import { PARQUET_TILE_SIZE, createParquetTexture } from './parquet';

const COLORS: Record<LibraryKind, { color: number; emissive: number }> = {
  wall: { color: 0xd9ccb0, emissive: 0x3f3a2c },
  floor: { color: 0x7a5434, emissive: 0x24180e },
  ceiling: { color: 0xeee8d8, emissive: 0x4a463c },
  frame: { color: 0xf1ece2, emissive: 0x403d36 },
  light: { color: 0xfff3d1, emissive: 0xfff3d1 },
  wainscot: { color: 0x4a2c18, emissive: 0x2a170a },
  wood: { color: 0x6b4426, emissive: 0x3a2412 },
  table: { color: 0x7a4a2a, emissive: 0x3a2412 },
};

const READING_WALL = { color: 0x6f8a66, emissive: 0x24351f };
const WOOD_TILE = 1.2;

export interface LibraryScene {
  group: THREE.Group;
  colliders: THREE.Box3[];
  dispose(): void;
}

export interface ReadingRoomOptions {
  anisotropy: number;
  woodUrl?: string;
  woodHorizontalUrl?: string;
}

function signTexture(name: string): THREE.CanvasTexture {
  const ctx = createTextureCanvas(760, 200);
  ctx.fillStyle = '#1f3b2c';
  ctx.fillRect(0, 0, 760, 200);
  ctx.strokeStyle = '#d9b86a';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 744, 184);
  ctx.fillStyle = '#ecd48f';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 84px Georgia, "Times New Roman", serif';
  ctx.fillText(name.toUpperCase(), 380, 104, 680);
  const texture = new THREE.CanvasTexture(ctx.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function toBox3(box: LibraryBox): THREE.Box3 {
  return new THREE.Box3(new THREE.Vector3(...box.min), new THREE.Vector3(...box.max));
}

function addBoxes(group: THREE.Group, boxes: LibraryBox[], materialOf: (box: LibraryBox) => THREE.Material, geometries: THREE.BufferGeometry[], scaleUv: boolean): void {
  for (const box of boxes) {
    const sx = box.max[0] - box.min[0];
    const sy = box.max[1] - box.min[1];
    const sz = box.max[2] - box.min[2];
    const geometry = new THREE.BoxGeometry(sx, sy, sz);
    if (scaleUv) {
      const uv = geometry.getAttribute('uv');
      const faces: [number, number][] = [
        [sz, sy],
        [sz, sy],
        [sx, sz],
        [sx, sz],
        [sx, sy],
        [sx, sy],
      ];
      faces.forEach(([w, h], face) => {
        for (let v = 0; v < 4; v++) {
          const index = face * 4 + v;
          uv.setXY(index, (uv.getX(index) * w) / WOOD_TILE, (uv.getY(index) * h) / WOOD_TILE);
        }
      });
    }
    geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, materialOf(box));
    mesh.name = box.name;
    mesh.position.set((box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2);
    group.add(mesh);
  }
}

export function createLibraryScene(plan: LibraryPlan, labels: { name: string }): LibraryScene {
  const group = new THREE.Group();
  group.name = 'couloir-bibliotheque';
  const geometries: THREE.BufferGeometry[] = [];
  const materials = new Map<LibraryKind, THREE.MeshStandardMaterial>();
  const textures: THREE.Texture[] = [];

  const materialOf = (box: LibraryBox): THREE.MeshStandardMaterial => {
    let material = materials.get(box.kind);
    if (!material) {
      const { color, emissive } = COLORS[box.kind];
      material = new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: box.kind === 'light' ? 1 : 0.55, roughness: 0.85, metalness: 0 });
      materials.set(box.kind, material);
    }
    return material;
  };
  addBoxes(group, plan.boxes, materialOf, geometries, false);

  const texture = signTexture(labels.name);
  textures.push(texture);
  const signGeometry = new THREE.PlaneGeometry(plan.sign.width, plan.sign.height);
  geometries.push(signGeometry);
  const signMaterial = new THREE.MeshBasicMaterial({ map: texture });
  const sign = new THREE.Mesh(signGeometry, signMaterial);
  sign.name = 'panneau-bibliotheque';
  sign.position.set(plan.sign.x, plan.sign.y, plan.sign.z);
  sign.rotation.y = Math.PI / 2;
  group.add(sign);

  return {
    group,
    colliders: plan.colliders.map(toBox3),
    dispose() {
      group.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials.values()) material.dispose();
      signMaterial.dispose();
      for (const item of textures) item.dispose();
    },
  };
}

function glowTexture(): THREE.CanvasTexture {
  const ctx = createTextureCanvas(128, 128);
  const gradient = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(255,214,140,0.9)');
  gradient.addColorStop(0.4, 'rgba(255,190,100,0.35)');
  gradient.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(ctx.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createReadingRoomScene(plan: ReadingRoomPlan, options: ReadingRoomOptions): LibraryScene {
  const group = new THREE.Group();
  group.name = 'salle-bibliotheque';
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const track = <T extends THREE.Material>(material: T): T => {
    materials.push(material);
    return material;
  };
  const trackTexture = <T extends THREE.Texture>(texture: T): T => {
    textures.push(texture);
    return texture;
  };

  const woodMaterials: THREE.MeshStandardMaterial[] = [];
  const woodMaterial = (color: number, emissive: number): THREE.MeshStandardMaterial => {
    const material = track(new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0.55, roughness: 0.62 }));
    woodMaterials.push(material);
    return material;
  };
  const kindMaterials = new Map<LibraryKind, THREE.Material>();
  const materialOf = (box: LibraryBox): THREE.Material => {
    let material = kindMaterials.get(box.kind);
    if (!material) {
      const palette = box.kind === 'wall' ? READING_WALL : COLORS[box.kind];
      if (box.kind === 'wood' || box.kind === 'table' || box.kind === 'wainscot') material = woodMaterial(palette.color, palette.emissive);
      else material = track(new THREE.MeshStandardMaterial({ color: palette.color, emissive: palette.emissive, emissiveIntensity: box.kind === 'light' ? 1 : 0.55, roughness: 0.85 }));
      kindMaterials.set(box.kind, material);
    }
    return material;
  };
  addBoxes(group, plan.boxes, materialOf, geometries, true);

  const wood = new Set([...woodMaterials]);
  if (options.woodUrl && wood.size > 0) {
    const loader = new THREE.TextureLoader();
    loader.load(
      options.woodUrl,
      (loaded) => {
        loaded.wrapS = THREE.RepeatWrapping;
        loaded.wrapT = THREE.RepeatWrapping;
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.anisotropy = options.anisotropy;
        trackTexture(loaded);
        for (const material of wood) {
          material.map = loaded;
          material.emissiveMap = loaded;
          material.color.setHex(0xffffff);
          material.emissive.setHex(0xffffff);
          material.emissiveIntensity = 0.42;
          material.needsUpdate = true;
        }
      },
      undefined,
      () => undefined,
    );
  }

  const floorWidth = plan.interior.maxX - plan.interior.minX;
  const floorDepth = plan.interior.maxZ - plan.interior.minZ;
  const parquet = trackTexture(createParquetTexture(options.anisotropy));
  parquet.wrapS = THREE.RepeatWrapping;
  parquet.wrapT = THREE.RepeatWrapping;
  parquet.repeat.set(floorWidth / PARQUET_TILE_SIZE, floorDepth / PARQUET_TILE_SIZE);
  const floorGeometry = new THREE.PlaneGeometry(floorWidth, floorDepth);
  geometries.push(floorGeometry);
  const floorMaterial = track(new THREE.MeshStandardMaterial({ map: parquet, emissiveMap: parquet, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.55 }));
  const floor = new THREE.Mesh(floorGeometry, floorMaterial);
  floor.name = 'bib-parquet';
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((plan.interior.minX + plan.interior.maxX) / 2, 0.002, (plan.interior.minZ + plan.interior.maxZ) / 2);
  group.add(floor);

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  geometries.push(unitBox);
  const edgeTexture = trackTexture(new THREE.CanvasTexture(pageEdgeCanvas()));
  edgeTexture.colorSpace = THREE.SRGBColorSpace;
  const edgeMaterial = track(new THREE.MeshStandardMaterial({ map: edgeTexture, emissiveMap: edgeTexture, emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.9 }));
  const bookGroups = new Map<string, { color: string; band: boolean; variant: number; matrices: THREE.Matrix4[] }>();
  const placer = new THREE.Object3D();
  const caseMatrix = new THREE.Matrix4();
  for (const item of plan.cases) {
    caseMatrix.makeRotationY(item.rotation).setPosition(item.x, 0, item.z);
    for (const row of planCaseRows(item.salt)) {
      for (const book of row.books) {
        const key = `${book.color}|${book.band}|${book.seed % 2}`;
        let entry = bookGroups.get(key);
        if (!entry) {
          entry = { color: book.color, band: book.band, variant: book.seed % 2, matrices: [] };
          bookGroups.set(key, entry);
        }
        placer.position.set(book.x, book.y, FRONT_Z - book.d / 2 + book.pull);
        placer.rotation.set(0, 0, -book.tilt);
        placer.scale.set(book.w, book.h, book.d);
        placer.updateMatrix();
        entry.matrices.push(new THREE.Matrix4().multiplyMatrices(caseMatrix, placer.matrix));
      }
    }
  }
  const leatherCache = new Map<string, THREE.MeshStandardMaterial>();
  const darkCache = new Map<string, THREE.MeshStandardMaterial>();
  for (const [key, entry] of bookGroups) {
    const spineTexture = trackTexture(new THREE.CanvasTexture(spineCanvas({ color: entry.color, band: entry.band, title: null, seed: entry.variant + 1 })));
    spineTexture.colorSpace = THREE.SRGBColorSpace;
    spineTexture.anisotropy = options.anisotropy;
    const spine = track(new THREE.MeshStandardMaterial({ map: spineTexture, emissiveMap: spineTexture, emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.58 }));
    let cover = leatherCache.get(entry.color);
    if (!cover) {
      const leather = trackTexture(new THREE.CanvasTexture(leatherCanvas(entry.color, 3, 64)));
      leather.colorSpace = THREE.SRGBColorSpace;
      cover = track(new THREE.MeshStandardMaterial({ map: leather, emissiveMap: leather, emissive: 0xffffff, emissiveIntensity: 0.38, roughness: 0.62 }));
      leatherCache.set(entry.color, cover);
    }
    let dark = darkCache.get(entry.color);
    if (!dark) {
      dark = track(new THREE.MeshStandardMaterial({ color: new THREE.Color(entry.color).multiplyScalar(0.45), emissive: new THREE.Color(entry.color).multiplyScalar(0.18), roughness: 0.85 }));
      darkCache.set(entry.color, dark);
    }
    const mesh = new THREE.InstancedMesh(unitBox, [cover, cover, edgeMaterial, dark, spine, edgeMaterial], entry.matrices.length);
    entry.matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.name = `bib-livres-${key}`;
    group.add(mesh);
  }

  const brass = track(new THREE.MeshStandardMaterial({ color: 0xc9a45a, emissive: 0x3a2e14, emissiveIntensity: 0.6, roughness: 0.4, metalness: 0.5 }));
  const shadeMaterial = track(new THREE.MeshStandardMaterial({ color: 0x1f5b3f, emissive: 0x2f8a5a, emissiveIntensity: 0.75, roughness: 0.4, side: THREE.DoubleSide }));
  const bulbMaterial = track(new THREE.MeshBasicMaterial({ color: 0xfff0c8 }));
  const glow = trackTexture(glowTexture());
  const glowMaterial = track(new THREE.MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
  const baseGeometry = new THREE.CylinderGeometry(0.1, 0.12, 0.03, 20);
  const stemGeometry = new THREE.CylinderGeometry(0.012, 0.012, LAMP_HEIGHT * 0.7, 10);
  const shadeGeometry = new THREE.CylinderGeometry(0.09, 0.2, 0.17, 28, 1, true);
  const bulbGeometry = new THREE.SphereGeometry(0.035, 12, 10);
  const poolGeometry = new THREE.PlaneGeometry(1.5, 1.5);
  geometries.push(baseGeometry, stemGeometry, shadeGeometry, bulbGeometry, poolGeometry);
  plan.lamps.forEach((lamp, index) => {
    const part = (geometry: THREE.BufferGeometry, material: THREE.Material, y: number, name: string) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = `bib-lampe-${index}-${name}`;
      mesh.position.set(lamp.x, lamp.y + y, lamp.z);
      group.add(mesh);
      return mesh;
    };
    part(baseGeometry, brass, 0.015, 'pied');
    part(stemGeometry, brass, 0.03 + (LAMP_HEIGHT * 0.7) / 2, 'tige');
    part(shadeGeometry, shadeMaterial, LAMP_HEIGHT - 0.06, 'abat-jour');
    part(bulbGeometry, bulbMaterial, LAMP_HEIGHT - 0.1, 'ampoule');
    const pool = part(poolGeometry, glowMaterial, 0.004, 'halo');
    pool.rotation.x = -Math.PI / 2;
  });

  return {
    group,
    colliders: plan.colliders.map(toBox3),
    dispose() {
      group.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      for (const item of textures) item.dispose();
      for (const child of group.children) if (child instanceof THREE.InstancedMesh) child.dispose();
    },
  };
}
