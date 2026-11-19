import type { RoomBounds } from '../scene/Room';

export const LIBRARY_WIDTH = 3.2;
export const LIBRARY_LENGTH = 7;
export const LIBRARY_HEIGHT = 3.4;
export const LIBRARY_WALL = 0.2;
export const LIBRARY_LEAF_WIDTH = 0.95;
export const LIBRARY_LEAF_HEIGHT = 2.6;

export type LibraryKind = 'wall' | 'floor' | 'ceiling' | 'leaf' | 'frame' | 'handle' | 'light';

export interface LibraryBox {
  name: string;
  kind: LibraryKind;
  min: [number, number, number];
  max: [number, number, number];
}

export interface LibrarySign {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
}

export interface LibraryInput {
  bounds: RoomBounds;
  wallThickness: number;
}

export interface LibraryPlan {
  interior: { minX: number; maxX: number; minZ: number; maxZ: number };
  boxes: LibraryBox[];
  colliders: LibraryBox[];
  sign: LibrarySign;
}

export function planLibrary(input: LibraryInput): LibraryPlan {
  const { bounds, wallThickness } = input;
  const eastX = bounds.west - wallThickness;
  const westX = eastX - LIBRARY_LENGTH;
  const centerZ = (bounds.north + bounds.south) / 2;
  const half = LIBRARY_WIDTH / 2;
  const interior = { minX: westX, maxX: eastX, minZ: centerZ - half, maxZ: centerZ + half };
  const top = LIBRARY_HEIGHT;
  const box = (name: string, kind: LibraryKind, minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number): LibraryBox => ({
    name,
    kind,
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
  });

  const walls = [
    box('mur-nord', 'wall', westX - LIBRARY_WALL, eastX, 0, top + 0.1, interior.minZ - LIBRARY_WALL, interior.minZ),
    box('mur-sud', 'wall', westX - LIBRARY_WALL, eastX, 0, top + 0.1, interior.maxZ, interior.maxZ + LIBRARY_WALL),
    box('mur-fond', 'wall', westX - LIBRARY_WALL, westX, 0, top + 0.1, interior.minZ - LIBRARY_WALL, interior.maxZ + LIBRARY_WALL),
  ];
  const boxes: LibraryBox[] = [
    ...walls,
    box('sol', 'floor', westX, bounds.west + 0.01, -0.1, -0.005, interior.minZ, interior.maxZ),
    box('plafond', 'ceiling', westX - LIBRARY_WALL, eastX, top, top + 0.1, interior.minZ - LIBRARY_WALL, interior.maxZ + LIBRARY_WALL),
    box('lumiere', 'light', westX + 0.6, eastX - 0.6, top - 0.04, top, centerZ - 0.25, centerZ + 0.25),
  ];

  const leafDepth = 0.08;
  const doorHalf = LIBRARY_LEAF_WIDTH;
  const frameThickness = 0.12;
  for (const side of [-1, 1]) {
    const minZ = side < 0 ? centerZ - doorHalf : centerZ;
    boxes.push(box(`battant-${side < 0 ? 'nord' : 'sud'}`, 'leaf', westX, westX + leafDepth, 0, LIBRARY_LEAF_HEIGHT, minZ + 0.01, minZ + doorHalf - 0.01));
    boxes.push(box(`poignee-${side < 0 ? 'nord' : 'sud'}`, 'handle', westX + leafDepth, westX + leafDepth + 0.05, 1.0, 1.2, centerZ + side * 0.08 - 0.02, centerZ + side * 0.08 + 0.02));
  }
  boxes.push(box('cadre-haut', 'frame', westX, westX + leafDepth + 0.02, LIBRARY_LEAF_HEIGHT, LIBRARY_LEAF_HEIGHT + frameThickness, centerZ - doorHalf - frameThickness, centerZ + doorHalf + frameThickness));
  boxes.push(box('cadre-nord', 'frame', westX, westX + leafDepth + 0.02, 0, LIBRARY_LEAF_HEIGHT + frameThickness, centerZ - doorHalf - frameThickness, centerZ - doorHalf));
  boxes.push(box('cadre-sud', 'frame', westX, westX + leafDepth + 0.02, 0, LIBRARY_LEAF_HEIGHT + frameThickness, centerZ + doorHalf, centerZ + doorHalf + frameThickness));

  return {
    interior,
    boxes,
    colliders: walls,
    sign: { x: westX + leafDepth + 0.03, y: LIBRARY_LEAF_HEIGHT + 0.5, z: centerZ, width: 1.9, height: 0.5 },
  };
}
