import { CASE, FRONT_Z, rowGeometry } from '../../lib/shelf-books.mjs';
import type { RoomBounds } from '../scene/Room';

export const LIBRARY_WIDTH = 3.2;
export const LIBRARY_LENGTH = 7;
export const LIBRARY_HEIGHT = 3.4;
export const LIBRARY_WALL = 0.2;
export const LIBRARY_DOOR_HALF = 0.95;
export const LIBRARY_DOOR_HEIGHT = 2.6;

export const READING_WIDTH = 8.4;
export const READING_LENGTH = 10;
export const READING_HEIGHT = 3.6;
export const TABLE_SIZE = { x: 1, z: 2.2, top: 0.76, thickness: 0.05 };
export const LAMP_HEIGHT = 0.42;

export type LibraryKind = 'wall' | 'floor' | 'ceiling' | 'frame' | 'light' | 'wainscot' | 'wood' | 'table';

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

export interface LibraryCase {
  name: string;
  x: number;
  z: number;
  rotation: number;
  salt: number;
}

export interface LibraryLamp {
  x: number;
  y: number;
  z: number;
}

export interface ReadingRoomPlan {
  interior: { minX: number; maxX: number; minZ: number; maxZ: number };
  boxes: LibraryBox[];
  colliders: LibraryBox[];
  cases: LibraryCase[];
  lamps: LibraryLamp[];
}

const box = (name: string, kind: LibraryKind, minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number): LibraryBox => ({
  name,
  kind,
  min: [minX, minY, minZ],
  max: [maxX, maxY, maxZ],
});

const round = (value: number): number => Math.round(value * 10000) / 10000 + 0;

export function planLibrary(input: LibraryInput): LibraryPlan {
  const { bounds, wallThickness } = input;
  const eastX = bounds.west - wallThickness;
  const westX = eastX - LIBRARY_LENGTH;
  const centerZ = (bounds.north + bounds.south) / 2;
  const half = LIBRARY_WIDTH / 2;
  const interior = { minX: westX, maxX: eastX, minZ: centerZ - half, maxZ: centerZ + half };
  const top = LIBRARY_HEIGHT;
  const wallTop = READING_HEIGHT + 0.1;

  const walls = [
    box('mur-nord', 'wall', westX - LIBRARY_WALL, eastX, 0, top + 0.1, interior.minZ - LIBRARY_WALL, interior.minZ),
    box('mur-sud', 'wall', westX - LIBRARY_WALL, eastX, 0, top + 0.1, interior.maxZ, interior.maxZ + LIBRARY_WALL),
    box('mur-fond-nord', 'wall', westX - LIBRARY_WALL, westX, 0, wallTop, interior.minZ - LIBRARY_WALL, centerZ - LIBRARY_DOOR_HALF),
    box('mur-fond-sud', 'wall', westX - LIBRARY_WALL, westX, 0, wallTop, centerZ + LIBRARY_DOOR_HALF, interior.maxZ + LIBRARY_WALL),
  ];
  const boxes: LibraryBox[] = [
    ...walls,
    box('linteau', 'wall', westX - LIBRARY_WALL, westX, LIBRARY_DOOR_HEIGHT, wallTop, centerZ - LIBRARY_DOOR_HALF, centerZ + LIBRARY_DOOR_HALF),
    box('sol', 'floor', westX, bounds.west + 0.01, -0.1, -0.005, interior.minZ, interior.maxZ),
    box('plafond', 'ceiling', westX - LIBRARY_WALL, eastX, top, top + 0.1, interior.minZ - LIBRARY_WALL, interior.maxZ + LIBRARY_WALL),
    box('lumiere', 'light', westX + 0.6, eastX - 0.6, top - 0.04, top, centerZ - 0.25, centerZ + 0.25),
  ];

  const frameDepth = 0.1;
  const frameThickness = 0.12;
  const doorHalf = LIBRARY_DOOR_HALF;
  boxes.push(box('cadre-haut', 'frame', westX, westX + frameDepth, LIBRARY_DOOR_HEIGHT, LIBRARY_DOOR_HEIGHT + frameThickness, centerZ - doorHalf - frameThickness, centerZ + doorHalf + frameThickness));
  boxes.push(box('cadre-nord', 'frame', westX, westX + frameDepth, 0, LIBRARY_DOOR_HEIGHT + frameThickness, centerZ - doorHalf - frameThickness, centerZ - doorHalf));
  boxes.push(box('cadre-sud', 'frame', westX, westX + frameDepth, 0, LIBRARY_DOOR_HEIGHT + frameThickness, centerZ + doorHalf, centerZ + doorHalf + frameThickness));

  return {
    interior,
    boxes,
    colliders: walls,
    sign: { x: westX + frameDepth + 0.03, y: LIBRARY_DOOR_HEIGHT + 0.5, z: centerZ, width: 1.9, height: 0.5 },
  };
}

function caseBoxes(item: LibraryCase): LibraryBox[] {
  const w = CASE.width;
  const front = FRONT_Z;
  const back = FRONT_Z - CASE.depth;
  const local: { name: string; x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }[] = [];
  const add = (name: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => local.push({ name, x0, x1, y0, y1, z0, z1 });
  add('flanc-a', -w / 2, -w / 2 + CASE.side, 0, CASE.height, back, front);
  add('flanc-b', w / 2 - CASE.side, w / 2, 0, CASE.height, back, front);
  add('fond', -w / 2 + CASE.side, w / 2 - CASE.side, CASE.base, CASE.height - CASE.top, back, back + 0.02);
  add('socle', -w / 2 + CASE.side, w / 2 - CASE.side, 0, CASE.base, back, front);
  add('corniche', -w / 2 - 0.05, w / 2 + 0.05, CASE.height - CASE.top, CASE.height + 0.05, back - 0.04, front + 0.05);
  for (const row of rowGeometry()) add(`planche-${row.index}`, -w / 2 + CASE.side, w / 2 - CASE.side, row.floor - CASE.plank, row.floor, back, front - 0.01);

  const cos = Math.round(Math.cos(item.rotation));
  const sin = Math.round(Math.sin(item.rotation));
  const toWorld = (lx: number, lz: number): [number, number] => [item.x + lx * cos + lz * sin, item.z - lx * sin + lz * cos];
  return local.map((part) => {
    const [ax, az] = toWorld(part.x0, part.z0);
    const [bx, bz] = toWorld(part.x1, part.z1);
    return box(`${item.name}-${part.name}`, 'wood', round(Math.min(ax, bx)), round(Math.max(ax, bx)), part.y0, part.y1, round(Math.min(az, bz)), round(Math.max(az, bz)));
  });
}

export function caseFootprint(item: LibraryCase): LibraryBox {
  const body = caseBoxes(item).filter((part) => /-(flanc-a|flanc-b|fond)$/.test(part.name));
  return box(
    `${item.name}-emprise`,
    'wood',
    Math.min(...body.map((p) => p.min[0])),
    Math.max(...body.map((p) => p.max[0])),
    0,
    CASE.height,
    Math.min(...body.map((p) => p.min[2])),
    Math.max(...body.map((p) => p.max[2])),
  );
}

export function planReadingRoom(input: LibraryInput): ReadingRoomPlan {
  const { bounds } = input;
  const corridor = planLibrary(input);
  const westX = corridor.interior.minX;
  const centerZ = (bounds.north + bounds.south) / 2;
  const east = westX - LIBRARY_WALL;
  const west = east - READING_LENGTH;
  const interior = { minX: west, maxX: east, minZ: centerZ - READING_WIDTH / 2, maxZ: centerZ + READING_WIDTH / 2 };
  const top = READING_HEIGHT;
  const k = LIBRARY_WALL;

  const walls = [
    box('bib-mur-nord', 'wall', west - k, westX, 0, top + 0.1, interior.minZ - k, interior.minZ),
    box('bib-mur-sud', 'wall', west - k, westX, 0, top + 0.1, interior.maxZ, interior.maxZ + k),
    box('bib-mur-ouest', 'wall', west - k, west, 0, top + 0.1, interior.minZ - k, interior.maxZ + k),
    box('bib-mur-est-nord', 'wall', east, westX, 0, top + 0.1, interior.minZ - k, corridor.interior.minZ - k),
    box('bib-mur-est-sud', 'wall', east, westX, 0, top + 0.1, corridor.interior.maxZ + k, interior.maxZ + k),
  ];
  const boxes: LibraryBox[] = [
    ...walls,
    box('bib-sol', 'floor', west, westX, -0.1, -0.005, interior.minZ, interior.maxZ),
    box('bib-plafond', 'ceiling', west - k, westX, top, top + 0.1, interior.minZ - k, interior.maxZ + k),
  ];
  for (let i = 0; i < 3; i++) {
    const x = west + 2.4 + i * 2.6;
    boxes.push(box(`bib-lumiere-${i}`, 'light', x - 0.8, x + 0.8, top - 0.04, top, centerZ - 0.3, centerZ + 0.3));
  }

  const inset = 0.05;
  const rail = 0.04;
  const wainscot = 1.05;
  boxes.push(box('bib-lambris-nord', 'wainscot', west, east, 0, wainscot, interior.minZ, interior.minZ + inset));
  boxes.push(box('bib-lambris-sud', 'wainscot', west, east, 0, wainscot, interior.maxZ - inset, interior.maxZ));
  boxes.push(box('bib-lambris-ouest', 'wainscot', west, west + inset, 0, wainscot, interior.minZ, interior.maxZ));
  boxes.push(box('bib-lambris-est-nord', 'wainscot', east - inset, east, 0, wainscot, interior.minZ, corridor.interior.minZ));
  boxes.push(box('bib-lambris-est-sud', 'wainscot', east - inset, east, 0, wainscot, corridor.interior.maxZ, interior.maxZ));
  boxes.push(box('bib-cimaise-nord', 'wood', west, east, wainscot, wainscot + rail, interior.minZ, interior.minZ + inset + 0.03));
  boxes.push(box('bib-cimaise-sud', 'wood', west, east, wainscot, wainscot + rail, interior.maxZ - inset - 0.03, interior.maxZ));
  boxes.push(box('bib-cimaise-ouest', 'wood', west, west + inset + 0.03, wainscot, wainscot + rail, interior.minZ, interior.maxZ));

  const reach = CASE.depth - FRONT_Z;
  const spots: { name: string; x: number; z: number; rotation: number }[] = [];
  for (let i = 0; i < 2; i++) {
    const along = west + 0.8 + CASE.width / 2 + i * CASE.width;
    const side = centerZ + (i === 0 ? -1 : 1) * (CASE.width / 2);
    spots.push({ name: `meuble-nord-${i}`, x: along, z: interior.minZ + reach, rotation: 0 });
    spots.push({ name: `meuble-sud-${i}`, x: along, z: interior.maxZ - reach, rotation: Math.PI });
    spots.push({ name: `meuble-ouest-${i}`, x: west + reach, z: side, rotation: Math.PI / 2 });
  }
  const cases: LibraryCase[] = spots.map((spot, index) => ({ name: spot.name, x: round(spot.x), z: round(spot.z), rotation: spot.rotation, salt: 1013 * (index + 1) }));
  for (const item of cases) boxes.push(...caseBoxes(item));

  const colliders: LibraryBox[] = [...walls, ...cases.map(caseFootprint)];
  const lamps: LibraryLamp[] = [];
  const half = { x: TABLE_SIZE.x / 2, z: TABLE_SIZE.z / 2 };
  const surface = TABLE_SIZE.top;
  [west + 3.2, west + 5.8].forEach((x, index) => {
    const name = `bib-table-${index}`;
    boxes.push(box(`${name}-plateau`, 'table', x - half.x, x + half.x, surface - TABLE_SIZE.thickness, surface, centerZ - half.z, centerZ + half.z));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = x + sx * (half.x - 0.1);
        const pz = centerZ + sz * (half.z - 0.1);
        boxes.push(box(`${name}-pied-${sx}-${sz}`, 'table', px - 0.035, px + 0.035, 0, surface - TABLE_SIZE.thickness, pz - 0.035, pz + 0.035));
      }
    }
    boxes.push(box(`${name}-tablier`, 'table', x - half.x + 0.12, x + half.x - 0.12, surface - 0.13, surface - TABLE_SIZE.thickness, centerZ - half.z + 0.1, centerZ + half.z - 0.1));
    colliders.push(box(`${name}-emprise`, 'table', x - half.x, x + half.x, 0, surface, centerZ - half.z, centerZ + half.z));
    lamps.push({ x: round(x), y: surface, z: round(centerZ + (index === 0 ? -0.7 : 0.7)) });
  });

  return { interior, boxes, colliders, cases, lamps };
}
