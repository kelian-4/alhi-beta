import * as THREE from 'three';
import type { LibraryKind, LibraryPlan } from '../rooms/libraryPlan';
import { createTextureCanvas } from '../utils/textureCanvas';

const COLORS: Record<LibraryKind, { color: number; emissive: number }> = {
  wall: { color: 0xd9ccb0, emissive: 0x3f3a2c },
  floor: { color: 0x7a5434, emissive: 0x24180e },
  ceiling: { color: 0xeee8d8, emissive: 0x4a463c },
  leaf: { color: 0x6b4426, emissive: 0x1f130a },
  frame: { color: 0xf1ece2, emissive: 0x403d36 },
  handle: { color: 0xc9a45a, emissive: 0x3a2e14 },
  light: { color: 0xfff3d1, emissive: 0xfff3d1 },
};

export interface LibraryScene {
  group: THREE.Group;
  colliders: THREE.Box3[];
  dispose(): void;
}

function signTexture(name: string, soon: string): THREE.CanvasTexture {
  const ctx = createTextureCanvas(760, 200);
  ctx.fillStyle = '#1f3b2c';
  ctx.fillRect(0, 0, 760, 200);
  ctx.strokeStyle = '#d9b86a';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 744, 184);
  ctx.fillStyle = '#ecd48f';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 76px Georgia, "Times New Roman", serif';
  ctx.fillText(name.toUpperCase(), 380, 80, 680);
  ctx.font = '400 40px Georgia, "Times New Roman", serif';
  ctx.fillText(soon, 380, 146, 680);
  const texture = new THREE.CanvasTexture(ctx.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createLibraryScene(plan: LibraryPlan, labels: { name: string; soon: string }): LibraryScene {
  const group = new THREE.Group();
  group.name = 'couloir-bibliotheque';
  const geometries: THREE.BufferGeometry[] = [];
  const materials = new Map<LibraryKind, THREE.MeshStandardMaterial>();
  const textures: THREE.Texture[] = [];

  const materialOf = (kind: LibraryKind): THREE.MeshStandardMaterial => {
    let material = materials.get(kind);
    if (!material) {
      const { color, emissive } = COLORS[kind];
      material = new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: kind === 'light' ? 1 : 0.55, roughness: kind === 'handle' ? 0.4 : 0.85, metalness: kind === 'handle' ? 0.4 : 0 });
      materials.set(kind, material);
    }
    return material;
  };

  for (const box of plan.boxes) {
    const geometry = new THREE.BoxGeometry(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]);
    geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, materialOf(box.kind));
    mesh.name = box.name;
    mesh.position.set((box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2);
    group.add(mesh);
  }

  const texture = signTexture(labels.name, labels.soon);
  textures.push(texture);
  const signGeometry = new THREE.PlaneGeometry(plan.sign.width, plan.sign.height);
  geometries.push(signGeometry);
  const signMaterial = new THREE.MeshBasicMaterial({ map: texture });
  const sign = new THREE.Mesh(signGeometry, signMaterial);
  sign.name = 'panneau-bibliotheque';
  sign.position.set(plan.sign.x, plan.sign.y, plan.sign.z);
  sign.rotation.y = Math.PI / 2;
  group.add(sign);

  const colliders = plan.colliders.map((box) => new THREE.Box3(new THREE.Vector3(...box.min), new THREE.Vector3(...box.max)));

  return {
    group,
    colliders,
    dispose() {
      group.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials.values()) material.dispose();
      signMaterial.dispose();
      for (const item of textures) item.dispose();
    },
  };
}
