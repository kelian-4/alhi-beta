import { CORNER_POOL, DECOR, SEAT_POOL } from '../data/decor.ts';
import { seededRandom } from '../utils/random.ts';
import type { Opening, RoomBounds, WallId } from '../scene/Room';

export interface DecorItem {
  model: string;
  x: number;
  z: number;
  rotY: number;
  height: number;
  plinth: number;
  plinthWidth: number;
  hx: number;
  hz: number;
}

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface DecorContext {
  bounds: RoomBounds;
  openings: readonly Opening[];
  artWalls: readonly WallId[];
  barrierDistance: number;
  doorWidth: number;
  obstacles?: readonly Rect[];
}

export const ROPE_CLEARANCE = 0.5;
export const WALL_CLEARANCE = 0.4;
export const DOOR_DEPTH = 2.2;
const DOOR_SIDE = 0.15;
const ITEM_GAP = 0.1;
const EPSILON = 1e-3;

export function visitorZone(context: DecorContext): Rect {
  const { bounds, artWalls, barrierDistance } = context;
  const inset = (wall: WallId) => (artWalls.includes(wall) ? barrierDistance + ROPE_CLEARANCE : WALL_CLEARANCE);
  return {
    minX: bounds.west + inset('ovest'),
    maxX: bounds.east - inset('est'),
    minZ: bounds.north + inset('nord'),
    maxZ: bounds.south - inset('sud'),
  };
}

export function doorClearances(context: DecorContext): Rect[] {
  const { bounds, openings, doorWidth } = context;
  return openings.map(({ wall, offset }) => {
    const half = doorWidth / 2 + DOOR_SIDE;
    if (wall === 'nord') return { minX: offset - half, maxX: offset + half, minZ: bounds.north, maxZ: bounds.north + DOOR_DEPTH };
    if (wall === 'sud') return { minX: offset - half, maxX: offset + half, minZ: bounds.south - DOOR_DEPTH, maxZ: bounds.south };
    if (wall === 'ovest') return { minX: bounds.west, maxX: bounds.west + DOOR_DEPTH, minZ: offset - half, maxZ: offset + half };
    return { minX: bounds.east - DOOR_DEPTH, maxX: bounds.east, minZ: offset - half, maxZ: offset + half };
  });
}

export function overlaps(a: Rect, b: Rect, gap = 0): boolean {
  return a.minX < b.maxX + gap && a.maxX > b.minX - gap && a.minZ < b.maxZ + gap && a.maxZ > b.minZ - gap;
}

export function rectOf(item: Pick<DecorItem, 'x' | 'z' | 'hx' | 'hz'>): Rect {
  return { minX: item.x - item.hx, maxX: item.x + item.hx, minZ: item.z - item.hz, maxZ: item.z + item.hz };
}

export function makeItem(model: string, x: number, z: number, targetX: number, targetZ: number): DecorItem {
  const spec = DECOR[model];
  const rotY = Math.atan2(targetX - x, targetZ - z) + spec.yaw;
  const cos = Math.abs(Math.cos(rotY));
  const sin = Math.abs(Math.sin(rotY));
  return {
    model,
    x,
    z,
    rotY,
    height: spec.height,
    plinth: spec.plinth?.height ?? 0,
    plinthWidth: spec.plinth?.width ?? 0,
    hx: cos * spec.halfX + sin * spec.halfZ,
    hz: sin * spec.halfX + cos * spec.halfZ,
  };
}

interface Anchor {
  x?: number;
  z?: number;
  sx?: number;
  sz?: number;
}

export function snapped(model: string, zone: Rect, anchor: Anchor, targetX: number, targetZ: number): DecorItem {
  let x = anchor.x ?? ((anchor.sx ?? 0) < 0 ? zone.minX : zone.maxX);
  let z = anchor.z ?? ((anchor.sz ?? 0) < 0 ? zone.minZ : zone.maxZ);
  let item = makeItem(model, x, z, targetX, targetZ);
  for (let pass = 0; pass < 8; pass++) {
    if (anchor.x === undefined) x = (anchor.sx ?? 0) < 0 ? zone.minX + item.hx : zone.maxX - item.hx;
    if (anchor.z === undefined) z = (anchor.sz ?? 0) < 0 ? zone.minZ + item.hz : zone.maxZ - item.hz;
    item = makeItem(model, x, z, targetX, targetZ);
  }
  return item;
}

class Placer {
  readonly items: DecorItem[] = [];
  private readonly zone: Rect;
  private readonly blocked: Rect[];

  constructor(context: DecorContext) {
    this.zone = visitorZone(context);
    this.blocked = [...doorClearances(context), ...(context.obstacles ?? [])];
  }

  get area(): Rect {
    return this.zone;
  }

  accepts(item: DecorItem): boolean {
    const rect = rectOf(item);
    const inside =
      rect.minX >= this.zone.minX - EPSILON &&
      rect.maxX <= this.zone.maxX + EPSILON &&
      rect.minZ >= this.zone.minZ - EPSILON &&
      rect.maxZ <= this.zone.maxZ + EPSILON;
    return inside && !this.blocked.some((other) => overlaps(rect, other)) && !this.items.some((other) => overlaps(rect, rectOf(other), ITEM_GAP));
  }

  add(item: DecorItem): boolean {
    if (!this.accepts(item)) return false;
    this.items.push(item);
    return true;
  }
}

export function planDecor(context: DecorContext): DecorItem[] {
  const { bounds, openings } = context;
  const placer = new Placer(context);
  const zone = placer.area;
  const middleZ = (bounds.north + bounds.south) / 2;

  for (const sx of [-1, 1]) placer.add(snapped('colonne', zone, { sx, sz: -1 }, 0, bounds.south));

  const doors = openings.filter((opening) => opening.wall === 'nord').sort((a, b) => a.offset - b.offset);
  for (let index = 0; index + 1 < doors.length; index++) {
    const model = index % 2 === 0 ? 'plante' : 'topiaire';
    placer.add(snapped(model, zone, { x: (doors[index].offset + doors[index + 1].offset) / 2, sz: -1 }, 0, bounds.south));
  }

  const width = bounds.east - bounds.west;
  const bustX = Math.min(width * 0.27, zone.maxX - 0.6);
  placer.add(makeItem('buste-anubis', -bustX, middleZ - 0.2, 0, bounds.south));
  placer.add(makeItem('buste-bastet', bustX, middleZ - 0.2, 0, bounds.south));

  placer.add(snapped('vase-gris', zone, { sx: -1, sz: 1 }, 0, middleZ));
  placer.add(snapped('amphore', zone, { sx: 1, sz: 1 }, 0, middleZ));

  for (const side of [-1, 1]) {
    placer.add(snapped('banc-pierre', zone, { sx: side, z: middleZ }, side < 0 ? bounds.west : bounds.east, middleZ));
  }
  return placer.items;
}

export interface RoomDecorOptions {
  seed: number;
  focus?: { x: number; z: number };
}

export function planRoomDecor(context: DecorContext, options: RoomDecorOptions): DecorItem[] {
  const placer = new Placer(context);
  const zone = placer.area;
  const random = seededRandom(options.seed);
  const centerX = (zone.minX + zone.maxX) / 2;
  const centerZ = (zone.minZ + zone.maxZ) / 2;

  const pool = [...CORNER_POOL];
  for (let index = pool.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [pool[index], pool[other]] = [pool[other], pool[index]];
  }
  const corners: [number, number][] = [
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, -1],
  ];
  let next = 0;
  for (const [sx, sz] of corners) {
    for (let attempt = 0; attempt < pool.length; attempt++) {
      const model = pool[(next + attempt) % pool.length];
      if (placer.add(snapped(model, zone, { sx, sz }, centerX, centerZ))) {
        next = (next + attempt + 1) % pool.length;
        break;
      }
    }
  }

  if (zone.maxX - zone.minX >= 5 && zone.maxZ - zone.minZ >= 5) {
    const seat = SEAT_POOL[Math.floor(random() * SEAT_POOL.length)];
    const focus = options.focus ?? { x: centerX, z: zone.minZ };
    placer.add(makeItem(seat, centerX, centerZ, focus.x, focus.z));
  }
  return placer.items;
}
