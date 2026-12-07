import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DECOR } from '../data/decor';
import type { DecorItem } from '../rooms/decorPlan';

const PLINTH_COLOR = 0xe9e4d8;
const loader = new GLTFLoader();
const templates = new Map<string, Promise<THREE.Object3D>>();
const plinthGeometries = new Map<string, THREE.BoxGeometry>();
const plinthMaterial = new THREE.MeshStandardMaterial({ color: PLINTH_COLOR, roughness: 0.6 });

export function loadModel(url: string, environment?: THREE.Texture): Promise<THREE.Object3D> {
  let pending = templates.get(url);
  if (!pending) {
    pending = loader.loadAsync(url).then((gltf) => {
      gltf.scene.traverse((object) => {
        const materials = [(object as THREE.Mesh).material ?? []].flat();
        for (const material of materials) {
          if (material instanceof THREE.MeshStandardMaterial && !material.envMap && environment) {
            material.envMap = environment;
            material.envMapIntensity = 0.7;
          }
        }
      });
      return gltf.scene;
    });
    templates.set(url, pending);
  }
  return pending;
}

export function preloadModels(items: readonly DecorItem[], modelsBase: string, environment?: THREE.Texture): Promise<unknown> {
  const urls = [...new Set(items.map((item) => `${modelsBase}/${DECOR[item.model].file}`))];
  return Promise.all(urls.map((url) => loadModel(url, environment).catch(() => null)));
}

export function modelRequests(): string[] {
  return [...templates.keys()];
}

export function resetModelCache(): void {
  templates.clear();
}

function plinthGeometry(width: number, height: number): THREE.BoxGeometry {
  const key = `${width}x${height}`;
  let geometry = plinthGeometries.get(key);
  if (!geometry) {
    geometry = new THREE.BoxGeometry(width, height, width);
    geometry.translate(0, height / 2, 0);
    plinthGeometries.set(key, geometry);
  }
  return geometry;
}

function standOnGround(object: THREE.Object3D, height: number): void {
  const before = new THREE.Box3().setFromObject(object);
  const size = before.max.y - before.min.y;
  if (size > 0) object.scale.multiplyScalar(height / size);
  object.updateMatrixWorld(true);
  const after = new THREE.Box3().setFromObject(object);
  const center = after.getCenter(new THREE.Vector3());
  object.position.set(-center.x, -after.min.y, -center.z);
}

export async function buildDecor(
  items: readonly DecorItem[],
  modelsBase: string,
  environment?: THREE.Texture,
): Promise<{ group: THREE.Group; colliders: THREE.Box3[] }> {
  const group = new THREE.Group();
  const colliders: THREE.Box3[] = [];
  const urls = [...new Set(items.map((item) => `${modelsBase}/${DECOR[item.model].file}`))];
  await Promise.all(urls.map((url) => loadModel(url, environment)));

  for (const item of items) {
    const source = await loadModel(`${modelsBase}/${DECOR[item.model].file}`, environment);
    const pivot = new THREE.Group();
    pivot.position.set(item.x, 0, item.z);
    pivot.rotation.y = item.rotY;

    if (item.mount === 'floor' && item.plinth > 0) {
      const plinth = new THREE.Mesh(plinthGeometry(item.plinthWidth, item.plinth), plinthMaterial);
      pivot.add(plinth);
    }

    const model = source.clone(true);
    standOnGround(model, item.height);
    const holder = new THREE.Group();
    holder.position.y = item.mount === 'floor' ? item.plinth + item.elevation : item.elevation;
    holder.add(model);
    pivot.add(holder);
    group.add(pivot);

    if (item.mount === 'floor') colliders.push(
      new THREE.Box3(
        new THREE.Vector3(item.x - item.hx, 0, item.z - item.hz),
        new THREE.Vector3(item.x + item.hx, item.height + item.plinth, item.z + item.hz),
      ),
    );
  }
  return { group, colliders };
}
