import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createBarriers, type BarrierConfig, type Barriers, type FloorPoint } from './Barriers';
import { createMoldingGeometry, type ProfilePoint } from './molding';
import { DEFAULT_STYLE, FLOOR_TONES, TRIM_COLORS, type RoomStyle } from '../data/roomStyle';
import { createParquetTexture, PARQUET_TILE_SIZE } from './parquet';
import { createTextureCanvas } from '../utils/textureCanvas';

export interface RoomConfig {
  height: number;
  wallThickness: number;
  door: { width: number; height: number };
}

export interface RoomBounds {
  west: number;
  east: number;
  south: number;
  north: number;
}

export const WALL_IDS = ['nord', 'sud', 'est', 'ovest'] as const;
export type WallId = (typeof WALL_IDS)[number];

export interface Opening {
  id: string;
  wall: WallId;
  offset: number;
  leaf?: boolean;
  glass?: boolean;
}

export interface RoomOptions {
  config: RoomConfig;
  bounds: RoomBounds;
  openings: readonly Opening[];
  artWalls: readonly WallId[];
  signs: Partial<Record<string, string>>;
  wallColor: string;
  style?: RoomStyle;
  barriers: BarrierConfig;
  maxAnisotropy: number;
  reflections: THREE.Texture;
}

export interface Wall {
  readonly center: THREE.Vector3;
  readonly normal: THREE.Vector3;
  readonly right: THREE.Vector3;
  readonly length: number;
}

export const WALL_AXES: Record<WallId, { readonly normal: THREE.Vector3; readonly right: THREE.Vector3 }> = {
  nord: { normal: new THREE.Vector3(0, 0, 1), right: new THREE.Vector3(1, 0, 0) },
  sud: { normal: new THREE.Vector3(0, 0, -1), right: new THREE.Vector3(-1, 0, 0) },
  est: { normal: new THREE.Vector3(-1, 0, 0), right: new THREE.Vector3(0, 0, 1) },
  ovest: { normal: new THREE.Vector3(1, 0, 0), right: new THREE.Vector3(0, 0, -1) },
};

export interface Room {
  readonly group: THREE.Group;
  readonly colliders: THREE.Box3[];
  readonly walls: Record<WallId, Wall>;
  readonly height: number;
  readonly bounds: RoomBounds;
  readonly openings: readonly Opening[];
  readonly leaves: Record<string, THREE.Object3D>;
  readonly leafColliders: Record<string, THREE.Box3>;
  setDoorClosed(id: string, closed: boolean): void;
  setBarriers(present: boolean): void;
  setSigns(signs: RoomOptions['signs']): void;
  dispose(): void;
}

export const SPOT_TRACK_DISTANCE = 1.55;

export const DRAW_ORDER = { inFront: -2, walls: -1 } as const;

const CEILING_COLOR = 0xf7f5f0;
const BASEBOARD_COLOR = 0x3d3833;
const THRESHOLD_COLOR = 0xd8d2c8;
const FIXTURE_COLOR = 0x2b2b2e;
const BASEBOARD_HEIGHT = 0.14;
const BASEBOARD_DEPTH = 0.015;
const LINING = 0.02;
const ARCHITRAVE_WIDTH = 0.16;
const BARRIER_END_GAP = 0.15;
const SIGN_WIDTH = 2.4;
const SIGN_HEIGHT = 0.42;
const SIGN_BACKGROUND = '#2b2724';
const SIGN_TEXT = '#f4efe6';
const LAYLIGHT_MARGIN = 2.8;
const LAYLIGHT_WELL = 0.3;
const LAYLIGHT_PANE = { width: 0.73, depth: 1.1 };
const TRACK_SIZE = { width: 0.05, height: 0.045 };
const LEAF_COLOR = 0x5a3b24;
const LEAF_PANEL_COLOR = 0x6b4630;
const LEAF_THICKNESS = 0.05;

const CORNICE: ProfilePoint[] = [
  { offset: -0.25, height: 0, shade: 0.8 },
  { offset: -0.25, height: 0.03, shade: 0.95 },
  { offset: -0.21, height: 0.04, shade: 1 },
  ...quarterCircle(-0.2, 0.23, 0.17, 5, [0.92, 0.82, 0.78, 0.8, 0.88]),
  { offset: -0.032, height: 0.245, shade: 1 },
  { offset: -0.02, height: 0.258, shade: 0.95 },
  { offset: -0.012, height: 0.262, shade: 0.85 },
  { offset: -0.012, height: 0.28, shade: 0.8 },
  { offset: 0, height: 0.28, shade: 0.7 },
];
const ARCHITRAVE: ProfilePoint[] = [
  { offset: 0, height: 0, shade: 0.75 },
  { offset: 0, height: 0.03, shade: 0.9 },
  { offset: 0.015, height: 0.035, shade: 1 },
  { offset: 0.055, height: 0.035, shade: 1 },
  { offset: 0.06, height: 0.042, shade: 0.95 },
  { offset: 0.11, height: 0.042, shade: 1 },
  { offset: 0.125, height: 0.052, shade: 1 },
  { offset: 0.145, height: 0.05, shade: 0.95 },
  { offset: ARCHITRAVE_WIDTH, height: 0.03, shade: 0.85 },
  { offset: ARCHITRAVE_WIDTH, height: 0, shade: 0.75 },
];
const LAYLIGHT_FRAME: ProfilePoint[] = [
  { offset: 0, height: -LAYLIGHT_WELL, shade: 0.7 },
  { offset: 0, height: 0.05, shade: 0.95 },
  { offset: 0.03, height: 0.07, shade: 1 },
  { offset: 0.1, height: 0.06, shade: 0.95 },
  { offset: 0.15, height: 0.02, shade: 0.88 },
  { offset: 0.16, height: 0, shade: 0.8 },
];

const UP = new THREE.Vector3(0, 1, 0);
const unitPlane = new THREE.PlaneGeometry(1, 1);
let materials: ReturnType<typeof createMaterials> | null = null;
const IN_FRONT = new Set<THREE.Material>();
const wallMaterials = new Map<string, THREE.MeshStandardMaterial>();
const floorMaterials = new Map<number, THREE.MeshStandardMaterial>();
const trimMaterials = new Map<number, THREE.MeshStandardMaterial>();

function floorMaterial(index: number, maxAnisotropy: number): THREE.MeshStandardMaterial {
  const tone = index % FLOOR_TONES.length;
  let material = floorMaterials.get(tone);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ map: createParquetTexture(maxAnisotropy, FLOOR_TONES[tone]), roughness: 0.5 });
    floorMaterials.set(tone, material);
  }
  return material;
}

function trimMaterial(index: number): THREE.MeshStandardMaterial {
  const tone = index % TRIM_COLORS.length;
  let material = trimMaterials.get(tone);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color: TRIM_COLORS[tone], roughness: 0.85, vertexColors: true });
    trimMaterials.set(tone, material);
    IN_FRONT.add(material);
  }
  return material;
}

function createMaterials(maxAnisotropy: number) {
  const created = {
    ceiling: new THREE.MeshStandardMaterial({ color: CEILING_COLOR, roughness: 1 }),
    baseboard: new THREE.MeshStandardMaterial({ color: BASEBOARD_COLOR, roughness: 0.6 }),
    threshold: new THREE.MeshStandardMaterial({ color: THRESHOLD_COLOR, roughness: 0.4 }),
    fixture: new THREE.MeshStandardMaterial({ color: FIXTURE_COLOR, roughness: 0.5, metalness: 0.3 }),
    glass: new THREE.MeshBasicMaterial({ map: createLaylightTexture(maxAnisotropy) }),
    leaf: {
      slab: new THREE.MeshStandardMaterial({ color: LEAF_COLOR, roughness: 0.55 }),
      panel: new THREE.MeshStandardMaterial({ color: LEAF_PANEL_COLOR, roughness: 0.5 }),
      brass: new THREE.MeshStandardMaterial({ color: 0xc29a4c, roughness: 0.3, metalness: 0.9 }),
    },
    glassDoor: {
      frame: new THREE.MeshStandardMaterial({ color: 0x2f2a24, roughness: 0.4, metalness: 0.7 }),
      brass: new THREE.MeshStandardMaterial({ color: 0xc29a4c, roughness: 0.3, metalness: 0.9 }),
      glass: new THREE.MeshStandardMaterial({
        color: 0xbfe3ee,
        roughness: 0.05,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    },
  };
  for (const material of [created.baseboard, created.fixture]) IN_FRONT.add(material);
  return created;
}

export function createRoom(options: RoomOptions): Room {
  const { height, wallThickness: thickness, door } = options.config;
  const { bounds, maxAnisotropy } = options;
  const width = bounds.east - bounds.west;
  const depth = bounds.south - bounds.north;
  const centerX = (bounds.west + bounds.east) / 2;
  const centerZ = (bounds.south + bounds.north) / 2;
  materials ??= createMaterials(maxAnisotropy);
  const shared = materials;
  const style = options.style ?? DEFAULT_STYLE;
  const trim = trimMaterial(style.trim);
  const wall = wallMaterial(style.wall || options.wallColor, height);
  const walls = Object.fromEntries(WALL_IDS.map((id) => [id, wallOf(id, bounds)])) as Record<WallId, Wall>;
  const frames = Object.fromEntries(WALL_IDS.map((id) => [id, wallFrame(walls[id])])) as Record<WallId, THREE.Matrix4>;

  const group = new THREE.Group();
  group.name = 'room';
  const colliders: THREE.Box3[] = [];
  const disposables: { dispose(): void }[] = [];
  const parts = new Parts();

  const addBox = (
    material: THREE.Material,
    frame: THREE.Matrix4 | null,
    x: number,
    y: number,
    z: number,
    size: THREE.Vector3Tuple,
    solid = false,
  ): void => {
    const geometry = new THREE.BoxGeometry(...size).translate(x, y, z);
    if (frame) geometry.applyMatrix4(frame);
    parts.add(material, geometry);
    if (solid) {
      geometry.computeBoundingBox();
      colliders.push(geometry.boundingBox!.clone());
    }
  };

  const floorGeometry = new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2);
  const uv = floorGeometry.getAttribute('uv');
  for (let index = 0; index < uv.count; index++) {
    uv.setXY(index, ((uv.getX(index) - 0.5) * width) / PARQUET_TILE_SIZE, (uv.getY(index) * depth) / PARQUET_TILE_SIZE);
  }
  disposables.push(floorGeometry);
  const floor = new THREE.Mesh(floorGeometry, floorMaterial(style.floor, maxAnisotropy));
  floor.position.set(centerX, 0, centerZ);
  group.add(floor);

  const laylight = { width: Math.max(2, width - 2 * LAYLIGHT_MARGIN), depth: Math.max(2, depth - 2 * LAYLIGHT_MARGIN) };
  const sideStrip = (width - laylight.width) / 2;
  const endStrip = (depth - laylight.depth) / 2;
  const ceilingPiece = (w: number, d: number, x: number, z: number) =>
    parts.add(shared.ceiling, new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2).translate(centerX + x, height, centerZ + z));
  for (const side of [-1, 1]) {
    ceilingPiece(sideStrip, depth, side * (width / 2 - sideStrip / 2), 0);
    ceilingPiece(laylight.width, endStrip, 0, side * (depth / 2 - endStrip / 2));
  }
  parts.add(trim, horizontalMolding(laylight.width / 2, laylight.depth / 2, LAYLIGHT_FRAME).translate(centerX, height, centerZ));
  const glassGeometry = new THREE.PlaneGeometry(laylight.width, laylight.depth).rotateX(Math.PI / 2);
  const glassUv = glassGeometry.getAttribute('uv');
  const panes = {
    x: Math.max(1, Math.round(laylight.width / LAYLIGHT_PANE.width)),
    z: Math.max(1, Math.round(laylight.depth / LAYLIGHT_PANE.depth)),
  };
  for (let index = 0; index < glassUv.count; index++) glassUv.setXY(index, glassUv.getX(index) * panes.x, glassUv.getY(index) * panes.z);
  disposables.push(glassGeometry);
  const glass = new THREE.Mesh(glassGeometry, shared.glass);
  glass.position.set(centerX, height + LAYLIGHT_WELL, centerZ);
  group.add(glass);

  parts.add(trim, horizontalMolding(width / 2, depth / 2, CORNICE).translate(centerX, height, centerZ));

  const track = { width: width - 2 * SPOT_TRACK_DISTANCE, depth: depth - 2 * SPOT_TRACK_DISTANCE };
  const trackY = height - TRACK_SIZE.height / 2;
  for (const side of [-1, 1]) {
    addBox(shared.fixture, null, centerX + (side * track.width) / 2, trackY, centerZ, [TRACK_SIZE.width, TRACK_SIZE.height, track.depth + TRACK_SIZE.width]);
    addBox(shared.fixture, null, centerX, trackY, centerZ + (side * track.depth) / 2, [track.width - TRACK_SIZE.width, TRACK_SIZE.height, TRACK_SIZE.width]);
  }

  const halfThickness = thickness / 2;
  const wallZ = -halfThickness / 2;
  const baseboardZ = BASEBOARD_DEPTH / 2;
  const closures: Record<string, THREE.Mesh> = {};
  const leaves: Record<string, THREE.Object3D> = {};
  const leafColliders: Record<string, THREE.Box3> = {};
  for (const id of WALL_IDS) {
    const { length } = walls[id];
    const frame = frames[id];
    const end = length / 2 + (runsAlongX(id) ? 0 : halfThickness);
    const here = options.openings.filter((opening) => opening.wall === id).sort((a, b) => a.offset - b.offset);
    if (here.length === 0) {
      addBox(wall, frame, 0, height / 2, wallZ, [2 * end, height, halfThickness], true);
      addBox(shared.baseboard, frame, 0, BASEBOARD_HEIGHT / 2, baseboardZ, [length, BASEBOARD_HEIGHT, BASEBOARD_DEPTH]);
      continue;
    }

    const edges = [-end];
    const baseEdges = [-length / 2];
    for (const { offset } of here) {
      edges.push(offset - door.width / 2, offset + door.width / 2);
      baseEdges.push(offset - door.width / 2 - ARCHITRAVE_WIDTH, offset + door.width / 2 + ARCHITRAVE_WIDTH);
    }
    edges.push(end);
    baseEdges.push(length / 2);
    for (let index = 0; index < edges.length; index += 2) {
      const [from, to] = [edges[index], edges[index + 1]];
      addBox(wall, frame, (from + to) / 2, height / 2, wallZ, [to - from, height, halfThickness], true);
      const [baseFrom, baseTo] = [baseEdges[index], baseEdges[index + 1]];
      if (baseTo - baseFrom > 0.01) {
        addBox(shared.baseboard, frame, (baseFrom + baseTo) / 2, BASEBOARD_HEIGHT / 2, baseboardZ, [baseTo - baseFrom, BASEBOARD_HEIGHT, BASEBOARD_DEPTH]);
      }
    }

    for (const opening of here) {
      const { offset } = opening;
      for (const side of [-1, 1]) {
        addBox(trim, frame, offset + side * (door.width / 2 - LINING / 2), door.height / 2, wallZ, [LINING, door.height, halfThickness]);
      }
      addBox(wall, frame, offset, (door.height + height) / 2, wallZ, [door.width, height - door.height, halfThickness]);
      addBox(trim, frame, offset, door.height - LINING / 2, wallZ, [door.width, LINING, halfThickness]);
      addBox(shared.threshold, frame, offset, 0.004, wallZ, [door.width, 0.008, halfThickness]);

      const inner = { halfWidth: door.width / 2 - LINING, halfHeight: (door.height - LINING) / 2 };
      const architrave = createMoldingGeometry(inner.halfWidth, inner.halfHeight, ARCHITRAVE, ['right', 'top', 'left']);
      parts.add(trim, architrave.translate(offset, inner.halfHeight, 0).applyMatrix4(frame));

      const closure = new THREE.Mesh(unitPlane, wall);
      placeOnWall(closure, frame, offset, door.height / 2, -halfThickness);
      closure.scale.set(door.width, door.height, 1);
      closure.visible = false;
      group.add(closure);
      closures[opening.id] = closure;

      if (opening.leaf || opening.glass) {
        const plug = new THREE.BoxGeometry(door.width, door.height, halfThickness + 0.12)
          .translate(offset, door.height / 2, -halfThickness / 2 - 0.06)
          .applyMatrix4(frame);
        plug.computeBoundingBox();
        const box = plug.boundingBox!.clone();
        plug.dispose();
        colliders.push(box);
        if (opening.leaf) {
          const built = createLeaf(opening, frame, door, halfThickness, shared.leaf);
          group.add(built.anchor);
          leaves[opening.id] = built.hinge;
          leafColliders[opening.id] = box;
          disposables.push(...built.geometries);
        } else {
          const built = createGlassDoor(opening, frame, door, halfThickness, shared.glassDoor);
          group.add(built.anchor);
          disposables.push(...built.geometries);
        }
      }
    }
  }

  for (const mesh of parts.build()) {
    if (mesh.material === wall) mesh.renderOrder = DRAW_ORDER.walls;
    else if (IN_FRONT.has(mesh.material as THREE.Material)) mesh.renderOrder = DRAW_ORDER.inFront;
    disposables.push(mesh.geometry);
    group.add(mesh);
  }

  const signY = door.height + ARCHITRAVE_WIDTH + 0.1 + SIGN_HEIGHT / 2;
  let signs: THREE.Mesh[] = [];
  const setSigns = (texts: RoomOptions['signs']): void => {
    for (const sign of signs) {
      group.remove(sign);
      const material = sign.material as THREE.MeshStandardMaterial;
      sign.geometry.dispose();
      material.map?.dispose();
      material.dispose();
    }
    signs = [];
    for (const opening of options.openings) {
      const text = texts[opening.id];
      if (!text) continue;
      const sign = createSign(text, maxAnisotropy);
      sign.renderOrder = DRAW_ORDER.inFront;
      placeOnWall(sign, frames[opening.wall], opening.offset, signY, 0.01);
      group.add(sign);
      signs.push(sign);
    }
  };
  setSigns(options.signs);

  const fixedColliders = colliders.length;
  let barriers: Barriers | null = null;
  const setBarriers = (present: boolean): void => {
    if (present === (barriers !== null)) return;
    if (barriers) {
      group.remove(barriers.group);
      barriers.dispose();
      barriers = null;
      colliders.length = fixedColliders;
      return;
    }
    barriers = createBarriers(barrierLines(bounds, options.artWalls, options.barriers.distance), options.barriers, options.reflections);
    group.add(barriers.group);
    colliders.push(...barriers.colliders);
  };

  return {
    group,
    colliders,
    walls,
    height,
    bounds,
    openings: options.openings,
    leaves,
    leafColliders,
    setDoorClosed: (id, closed) => {
      const closure = closures[id];
      if (closure) closure.visible = closed;
    },
    setBarriers,
    setSigns,
    dispose: () => {
      setBarriers(false);
      setSigns({});
      for (const item of disposables) item.dispose();
    },
  };
}

export function runsAlongX(wall: WallId): boolean {
  return wall === 'nord' || wall === 'sud';
}

export const CLOCKWISE: readonly WallId[] = ['sud', 'ovest', 'nord', 'est'];

export function barrierLines(bounds: RoomBounds, artWalls: readonly WallId[], inset: number): FloorPoint[][] {
  const line = { ovest: bounds.west + inset, est: bounds.east - inset, nord: bounds.north + inset, sud: bounds.south - inset };
  const stop = {
    ovest: bounds.west + BARRIER_END_GAP,
    est: bounds.east - BARRIER_END_GAP,
    nord: bounds.north + BARRIER_END_GAP,
    sud: bounds.south - BARRIER_END_GAP,
  };
  const point = (wall: WallId, along: number): FloorPoint => (runsAlongX(wall) ? { x: along, z: line[wall] } : { x: line[wall], z: along });
  const corner = (a: WallId, b: WallId): FloorPoint => (runsAlongX(a) ? { x: line[b], z: line[a] } : { x: line[a], z: line[b] });
  const at = (index: number) => CLOCKWISE[index % CLOCKWISE.length];
  const hasArt = (wall: WallId) => artWalls.includes(wall);

  const first = CLOCKWISE.findIndex((wall) => !hasArt(wall));
  if (first < 0) {
    const loop = CLOCKWISE.map((wall, index) => corner(wall, at(index + 1)));
    return [[...loop, loop[0]]];
  }
  const lines: FloorPoint[][] = [];
  let current: FloorPoint[] = [];
  for (let step = 1; step < CLOCKWISE.length; step++) {
    const [previous, wall, next] = [at(first + step - 1), at(first + step), at(first + step + 1)];
    if (!hasArt(wall)) continue;
    if (!hasArt(previous)) lines.push((current = [point(wall, stop[previous])]));
    current.push(hasArt(next) ? corner(wall, next) : point(wall, stop[next]));
  }
  return lines;
}

function wallOf(id: WallId, bounds: RoomBounds): Wall {
  const centerX = (bounds.west + bounds.east) / 2;
  const centerZ = (bounds.south + bounds.north) / 2;
  const center = {
    nord: new THREE.Vector3(centerX, 0, bounds.north),
    sud: new THREE.Vector3(centerX, 0, bounds.south),
    est: new THREE.Vector3(bounds.east, 0, centerZ),
    ovest: new THREE.Vector3(bounds.west, 0, centerZ),
  }[id];
  const length = runsAlongX(id) ? bounds.east - bounds.west : bounds.south - bounds.north;
  return { center, normal: WALL_AXES[id].normal.clone(), right: WALL_AXES[id].right.clone(), length };
}

function wallFrame(wall: Wall): THREE.Matrix4 {
  return new THREE.Matrix4().makeBasis(wall.right, UP, wall.normal).setPosition(wall.center);
}

function placeOnWall(object: THREE.Object3D, frame: THREE.Matrix4, x: number, y: number, z: number): void {
  object.position.set(x, y, z).applyMatrix4(frame);
  object.quaternion.setFromRotationMatrix(frame);
}

class Parts {
  private readonly pieces = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(material: THREE.Material, geometry: THREE.BufferGeometry): void {
    const list = this.pieces.get(material) ?? [];
    list.push(geometry);
    this.pieces.set(material, list);
  }

  build(): THREE.Mesh[] {
    return [...this.pieces].map(([material, geometries]) => {
      const prepared = geometries.map((source) => {
        const geometry = source.index ? source.toNonIndexed() : source;
        if (geometry !== source) source.dispose();
        geometry.deleteAttribute('uv');
        const hasColor = geometry.hasAttribute('color');
        if (material.vertexColors && !hasColor) {
          const white = new Float32Array(geometry.getAttribute('position').count * 3).fill(1);
          geometry.setAttribute('color', new THREE.BufferAttribute(white, 3));
        } else if (!material.vertexColors && hasColor) geometry.deleteAttribute('color');
        return geometry;
      });
      const merged = mergeGeometries(prepared);
      if (!merged) throw new Error('Impossibile unire le geometrie della sala');
      for (const geometry of prepared) geometry.dispose();
      return new THREE.Mesh(merged, material);
    });
  }
}

function horizontalMolding(halfWidth: number, halfDepth: number, profile: readonly ProfilePoint[]): THREE.BufferGeometry {
  return createMoldingGeometry(halfWidth, halfDepth, profile).rotateX(Math.PI / 2);
}

function quarterCircle(centerOffset: number, centerHeight: number, radius: number, count: number, shades: readonly number[]): ProfilePoint[] {
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / (count - 1)) * (Math.PI / 2);
    return { offset: centerOffset + radius * Math.sin(angle), height: centerHeight - radius * Math.cos(angle), shade: shades[index] };
  });
}

function wallMaterial(color: string, height: number): THREE.MeshStandardMaterial {
  const cached = wallMaterials.get(color);
  if (cached) return cached;
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.92 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vWorldHeight;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWorldHeight = (modelMatrix * vec4(transformed, 1.0)).y;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWorldHeight;').replace(
      '#include <aomap_fragment>',
      `#include <aomap_fragment>
      reflectedLight.indirectDiffuse *= 1.0 - 0.28 * (1.0 - smoothstep(0.0, 1.1, vWorldHeight))
        - 0.18 * smoothstep(${(height - 0.9).toFixed(2)}, ${height.toFixed(2)}, vWorldHeight);`,
    );
  };
  material.customProgramCacheKey = () => `wall-shade-${height}`;
  wallMaterials.set(color, material);
  return material;
}

function createLaylightTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const ctx = createTextureCanvas(size, size);
  const gradient = ctx.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size * 0.75);
  gradient.addColorStop(0, '#fffcf4');
  gradient.addColorStop(1, '#eee6d6');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#8d857a';
  ctx.lineWidth = 6;
  ctx.strokeRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(ctx.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

function createSign(text: string, maxAnisotropy: number): THREE.Mesh {
  const ctx = createTextureCanvas(1024, Math.round((1024 * SIGN_HEIGHT) / SIGN_WIDTH));
  const { canvas } = ctx;
  ctx.fillStyle = SIGN_BACKGROUND;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = SIGN_TEXT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let size = 72;
  do {
    ctx.font = `italic ${size}px Georgia, 'Times New Roman', serif`;
    size -= 4;
  } while (ctx.measureText(text).width > canvas.width - 80 && size > 32);
  ctx.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width - 80);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(SIGN_WIDTH, SIGN_HEIGHT), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.8 }));
  sign.name = 'sign';
  return sign;
}

interface LeafMaterials {
  slab: THREE.Material;
  panel: THREE.Material;
  brass: THREE.Material;
}

interface GlassMaterials {
  frame: THREE.Material;
  brass: THREE.Material;
  glass: THREE.Material;
}

function createLeaf(
  opening: Opening,
  frame: THREE.Matrix4,
  door: { width: number; height: number },
  halfThickness: number,
  materials: LeafMaterials,
): { anchor: THREE.Group; hinge: THREE.Group; geometries: THREE.BufferGeometry[] } {
  const geometries: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number) => {
    const geometry = new THREE.BoxGeometry(w, h, d);
    geometries.push(geometry);
    return geometry;
  };

  const anchor = new THREE.Group();
  anchor.position.set(opening.offset - door.width / 2, 0, -halfThickness / 2).applyMatrix4(frame);
  anchor.quaternion.setFromRotationMatrix(frame);
  const hinge = new THREE.Group();
  hinge.name = 'hinge';
  anchor.add(hinge);

  const slabWidth = door.width - 0.02;
  const slabHeight = door.height - 0.015;
  const slab = new THREE.Mesh(box(slabWidth, slabHeight, LEAF_THICKNESS), materials.slab);
  slab.position.set(door.width / 2, slabHeight / 2 + 0.005, 0);
  slab.name = 'door';
  hinge.add(slab);

  const panelWidth = slabWidth * 0.68;
  for (const [centerY, panelHeight] of [
    [slabHeight * 0.74, slabHeight * 0.3],
    [slabHeight * 0.3, slabHeight * 0.44],
  ]) {
    const panel = new THREE.Mesh(box(panelWidth, panelHeight, 0.012), materials.panel);
    panel.position.set(door.width / 2, centerY, LEAF_THICKNESS / 2 + 0.004);
    panel.name = 'door';
    hinge.add(panel);
  }

  const handle = new THREE.Mesh(box(0.03, 0.14, 0.03), materials.brass);
  handle.position.set(door.width - 0.13, 1.02, LEAF_THICKNESS / 2 + 0.03);
  handle.name = 'door';
  hinge.add(handle);

  for (const mesh of hinge.children) mesh.userData.openingId = opening.id;

  return { anchor, hinge, geometries };
}

function createGlassDoor(
  opening: Opening,
  frame: THREE.Matrix4,
  door: { width: number; height: number },
  halfThickness: number,
  materials: GlassMaterials,
): { anchor: THREE.Group; geometries: THREE.BufferGeometry[] } {
  const geometries: THREE.BufferGeometry[] = [];
  const anchor = new THREE.Group();
  anchor.position.set(opening.offset, 0, -halfThickness / 2).applyMatrix4(frame);
  anchor.quaternion.setFromRotationMatrix(frame);

  const bar = (material: THREE.Material, width: number, height: number, depth: number, x: number, y: number, z = 0) => {
    const geometry = new THREE.BoxGeometry(width, height, depth);
    geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    anchor.add(mesh);
  };
  const stile = 0.07;
  const kick = 0.35;
  const half = door.width / 2;
  bar(materials.frame, stile, door.height, 0.08, -half + stile / 2, door.height / 2);
  bar(materials.frame, stile, door.height, 0.08, half - stile / 2, door.height / 2);
  bar(materials.frame, 0.06, door.height, 0.08, 0, door.height / 2);
  bar(materials.frame, door.width, stile, 0.08, 0, door.height - stile / 2);
  bar(materials.frame, door.width, kick, 0.08, 0, kick / 2);
  bar(materials.frame, door.width, 0.05, 0.08, 0, 1.15);

  const paneWidth = half - stile - 0.03;
  const paneHeight = door.height - kick - stile;
  for (const side of [-1, 1]) {
    const geometry = new THREE.PlaneGeometry(paneWidth, paneHeight);
    geometries.push(geometry);
    const pane = new THREE.Mesh(geometry, materials.glass);
    pane.position.set(side * (0.03 + paneWidth / 2), kick + paneHeight / 2, 0);
    pane.renderOrder = 5;
    anchor.add(pane);
    bar(materials.brass, 0.03, 0.4, 0.03, side * 0.14, 1.05, 0.06);
  }
  return { anchor, geometries };
}
