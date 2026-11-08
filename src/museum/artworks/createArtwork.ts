import * as THREE from 'three';
import { createMoldingGeometry, type ProfilePoint } from '../scene/molding';
import { SPOT_TRACK_DISTANCE, type Wall } from '../scene/Room';
import { isDecor, type Artwork } from './artworksData';
import { createLabel, LABEL_CENTER_HEIGHT, LABEL_GAP, LABEL_WIDTH } from './label';

export interface ArtworkContext {
  frameMaterial: THREE.Material;
  maxAnisotropy: number;
  ceilingHeight: number;
  spotStrength: number;
}

export interface ArtworkSpot {
  position: THREE.Vector3;
  target: THREE.Vector3;
  angle: number;
  intensity: number;
}

const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);

const MIN_FRAME_DEPTH = 0.05;
const FRAME_DEPTH_RATIO = 0.45;
const REBATE = 0.01;
export const CANVAS_OFFSET = 0.02;

const SPOT_STEM = 0.1;
const SPOT_BODY_LENGTH = 0.16;
const TRACK_HEIGHT = 0.045;

const FRAME_PROFILE: readonly [offset: number, height: number, shade: number][] = [
  [0.02, 0.62, 0.75],
  [0.06, 0.72, 1],
  [0.1, 0.66, 0.85],
  [0.16, 0.58, 0.62],
  [0.28, 0.63, 0.66],
  [0.42, 0.76, 0.82],
  [0.56, 0.9, 0.95],
  [0.68, 0.98, 1],
  [0.78, 1, 1],
  [0.88, 0.94, 0.96],
  [0.95, 0.8, 0.9],
  [0.99, 0.6, 0.82],
  [1, 0.45, 0.75],
  [1, 0, 0.6],
];

const LOADING_COLOR = 0x2a2622;

const trackBodyGeometry = markShared(new THREE.CylinderGeometry(0.06, 0.045, 0.16, 20));
const trackLensGeometry = markShared(new THREE.CircleGeometry(0.055, 20));
const trackStemGeometry = markShared(new THREE.CylinderGeometry(0.008, 0.008, 1, 8));
const trackBodyMaterial = markShared(new THREE.MeshStandardMaterial({ color: 0x2b2b2e, roughness: 0.5, metalness: 0.3 }));
const trackLensMaterial = markShared(new THREE.MeshBasicMaterial({ color: 0xfff4e2 }));

export function markShared<T extends THREE.BufferGeometry | THREE.Material>(resource: T): T {
  resource.userData.shared = true;
  return resource;
}

export function frameWidthFor(artwork: Pick<Artwork, 'width' | 'height'>): number {
  return 0.05 + 0.04 * Math.max(artwork.width, artwork.height);
}

export function horizontalExtent(artwork: Pick<Artwork, 'width' | 'height' | 'role'>): { left: number; right: number } {
  const halfOuterWidth = artwork.width / 2 + frameWidthFor(artwork);
  if (isDecor(artwork)) return { left: halfOuterWidth, right: halfOuterWidth };
  return { left: halfOuterWidth, right: halfOuterWidth + LABEL_GAP + LABEL_WIDTH };
}

export function createArtwork(
  artwork: Artwork,
  wall: Wall,
  position: number,
  centerHeight: number,
  context: ArtworkContext,
): THREE.Group {
  const group = new THREE.Group();
  group.name = `artwork:${artwork.id}`;
  group.userData.artwork = artwork;
  group.renderOrder = -1;
  group.position.copy(wall.center).addScaledVector(wall.right, position).setY(centerHeight);
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(wall.right, UP, wall.normal));

  const canvas = new THREE.Mesh(
    new THREE.PlaneGeometry(artwork.width, artwork.height),
    new THREE.MeshStandardMaterial({ color: LOADING_COLOR, roughness: 0.85 }),
  );
  canvas.name = 'canvas';
  canvas.position.z = CANVAS_OFFSET;
  group.add(canvas);

  const frameWidth = frameWidthFor(artwork);
  const frame = new THREE.Mesh(createFrameGeometry(artwork.width, artwork.height, frameWidth), context.frameMaterial);
  frame.name = 'frame';
  group.add(frame);

  if (!isDecor(artwork)) {
    const label = createLabel(artwork, context.maxAnisotropy);
    label.position.set(artwork.width / 2 + frameWidth + LABEL_GAP + LABEL_WIDTH / 2, LABEL_CENTER_HEIGHT - centerHeight, 0);
    group.add(label);
  }

  addSpotlight(group, artwork, centerHeight, context);
  return group;
}

export function setArtworkTexture(group: THREE.Object3D, texture: THREE.Texture): void {
  const canvas = group.getObjectByName('canvas') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | undefined;
  if (!canvas) return;
  canvas.material.map?.dispose();
  canvas.material.map = texture;
  canvas.material.color.set(0xffffff);
  canvas.material.needsUpdate = true;
}

export function clearArtworkTexture(group: THREE.Object3D): void {
  const canvas = group.getObjectByName('canvas') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | undefined;
  if (!canvas?.material.map) return;
  canvas.material.map.dispose();
  canvas.material.map = null;
  canvas.material.color.set(LOADING_COLOR);
  canvas.material.needsUpdate = true;
}

export function spotOf(group: THREE.Object3D): ArtworkSpot {
  return group.userData.spot as ArtworkSpot;
}

export function disposeArtwork(group: THREE.Object3D): void {
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    if (!object.geometry.userData.shared) object.geometry.dispose();
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (material.userData.shared) continue;
      (material as THREE.MeshStandardMaterial).map?.dispose();
      material.dispose();
    }
  });
}

export function createFrameGeometry(width: number, height: number, frameWidth: number): THREE.BufferGeometry {
  const depth = Math.max(MIN_FRAME_DEPTH, frameWidth * FRAME_DEPTH_RATIO);
  const profile: ProfilePoint[] = [
    { offset: -REBATE, height: CANVAS_OFFSET + 0.003, shade: 0.55 },
    ...FRAME_PROFILE.map(([offset, height, shade]) => ({ offset: offset * frameWidth, height: height * depth, shade })),
  ];
  return createMoldingGeometry(width / 2, height / 2, profile);
}

function addSpotlight(group: THREE.Group, artwork: Artwork, centerHeight: number, lighting: ArtworkContext): void {
  const frameWidth = frameWidthFor(artwork);
  const trackY = lighting.ceilingHeight - TRACK_HEIGHT - centerHeight;
  const pivot = new THREE.Vector3(0, trackY - SPOT_STEM, SPOT_TRACK_DISTANCE);
  const target = new THREE.Vector3(0, 0, CANVAS_OFFSET);
  const direction = target.clone().sub(pivot).normalize();
  const lens = pivot.clone().addScaledVector(direction, SPOT_BODY_LENGTH);
  const distance = lens.distanceTo(target);

  const coverage = Math.max(artwork.width / 2 + frameWidth, (artwork.height / 2 + frameWidth) / 2) * 1.2;
  const spot: ArtworkSpot = { position: lens, target, angle: Math.atan(coverage / distance), intensity: lighting.spotStrength * distance * distance };
  group.userData.spot = spot;

  const body = new THREE.Mesh(trackBodyGeometry, trackBodyMaterial);
  body.position.copy(lens).addScaledVector(direction, -SPOT_BODY_LENGTH / 2);
  body.quaternion.setFromUnitVectors(UP, direction);

  const lensMesh = new THREE.Mesh(trackLensGeometry, trackLensMaterial);
  lensMesh.position.copy(lens).addScaledVector(direction, 0.002);
  lensMesh.quaternion.setFromUnitVectors(FORWARD, direction);

  const stem = new THREE.Mesh(trackStemGeometry, trackBodyMaterial);
  stem.scale.y = SPOT_STEM;
  stem.position.set(pivot.x, pivot.y + SPOT_STEM / 2, pivot.z);

  group.add(body, lensMesh, stem);
}
