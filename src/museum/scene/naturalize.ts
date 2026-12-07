import * as THREE from 'three';
import { createTextureCanvas } from '../utils/textureCanvas';

const LEAF_GREENS = [0x3f6b34, 0x4c7a3a, 0x35602f, 0x567f3e];

export interface Naturalized {
  dispose(): void;
}

function noiseTexture(base: string, light: string, dark: string, size: number, streaks: boolean): THREE.CanvasTexture {
  const ctx = createTextureCanvas(size, size);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  let seed = 1234567;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < size * 5; i++) {
    ctx.fillStyle = random() < 0.5 ? light : dark;
    ctx.globalAlpha = 0.12 + random() * 0.2;
    const x = random() * size;
    const y = random() * size;
    if (streaks) ctx.fillRect(x, y, 1 + random() * 2, 6 + random() * 18);
    else ctx.fillRect(x, y, 2 + random() * 5, 2 + random() * 5);
  }
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(ctx.canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function naturalize(root: THREE.Object3D): Naturalized {
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const cache = new Map<string, THREE.Material>();
  const leaves = noiseTexture('#4a7a3a', '#7aa85a', '#2d5126', 96, false);
  const bark = noiseTexture('#5a4330', '#7a5c42', '#3a2a1c', 64, true);
  textures.push(leaves, bark);

  const make = (key: string, build: () => THREE.Material): THREE.Material => {
    let material = cache.get(key);
    if (!material) {
      material = build();
      cache.set(key, material);
      materials.push(material);
    }
    return material;
  };

  const replace = (mesh: THREE.Mesh, material: THREE.Material): THREE.Material => {
    switch (material.name) {
      case 'BlackOutline':
        return make('outline', () => new THREE.MeshBasicMaterial({ visible: false }));
      case 'TreeLeaves': {
        const world = mesh.getWorldPosition(new THREE.Vector3());
        const tone = Math.abs(Math.round(world.x * 7 + world.z * 13)) % LEAF_GREENS.length;
        return make(`leaves${tone}`, () => new THREE.MeshStandardMaterial({ color: LEAF_GREENS[tone], map: leaves, roughness: 0.92, metalness: 0 }));
      }
      case 'TreeWood':
        return make('wood', () => new THREE.MeshStandardMaterial({ color: 0xffffff, map: bark, roughness: 0.95, metalness: 0 }));
      case 'Water':
        return make('water', () => new THREE.MeshStandardMaterial({ color: 0x5f8da3, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.82 }));
      case 'Path01':
        return make('stone', () => new THREE.MeshStandardMaterial({ color: 0xb9b4a8, roughness: 0.88, metalness: 0 }));
      default:
        return material;
    }
  };

  root.updateMatrixWorld(true);
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map((material) => replace(mesh, material)) : replace(mesh, mesh.material);
  });

  return {
    dispose() {
      for (const material of materials) material.dispose();
      for (const texture of textures) texture.dispose();
    },
  };
}
