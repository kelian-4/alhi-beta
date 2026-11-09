import { CEILING_POOL, CENTER_POOL, CORNER_POOL, DECOR, EDGE_POOL, SEAT_POOL, WALL_POOL, type Mount } from '../data/decor.ts';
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
  mount: Mount;
  elevation: number;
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
  wallHeight?: number;
}

export const ROPE_CLEARANCE = 0.5;
export const WALL_CLEARANCE = 0.4;
export const DOOR_DEPTH = 2.2;
const DOOR_SIDE = 0.15;
const ITEM_GAP = 0.1;
const WALL_DOOR_GAP = 0.6;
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
    mount: spec.mount ?? 'floor',
    elevation: spec.elevation ?? 0,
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
  private readonly doors: Rect[];
  private readonly bounds: RoomBounds;

  constructor(context: DecorContext) {
    this.zone = visitorZone(context);
    this.doors = doorClearances(context);
    this.blocked = [...this.doors, ...(context.obstacles ?? [])];
    this.bounds = context.bounds;
  }

  get area(): Rect {
    return this.zone;
  }

  accepts(item: DecorItem): boolean {
    const rect = rectOf(item);
    if (item.mount === 'ceiling') {
      const inside = rect.minX >= this.bounds.west + 0.5 && rect.maxX <= this.bounds.east - 0.5 && rect.minZ >= this.bounds.north + 0.5 && rect.maxZ <= this.bounds.south - 0.5;
      return inside && !this.items.some((other) => other.mount === 'ceiling');
    }
    if (item.mount === 'wall') {
      const { bounds } = this;
      const inside = rect.minX >= bounds.west - EPSILON && rect.maxX <= bounds.east + EPSILON && rect.minZ >= bounds.north - EPSILON && rect.maxZ <= bounds.south + EPSILON;
      return (
        inside &&
        !this.doors.some((door) => overlaps(rect, door, WALL_DOOR_GAP)) &&
        !this.items.some((other) => other.mount === 'wall' && overlaps(rect, rectOf(other), ITEM_GAP))
      );
    }
    const inside =
      rect.minX >= this.zone.minX - EPSILON &&
      rect.maxX <= this.zone.maxX + EPSILON &&
      rect.minZ >= this.zone.minZ - EPSILON &&
      rect.maxZ <= this.zone.maxZ + EPSILON;
    return (
      inside &&
      !this.blocked.some((other) => overlaps(rect, other)) &&
      !this.items.some((other) => other.mount === 'floor' && overlaps(rect, rectOf(other), ITEM_GAP))
    );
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

export const PROMOTION_CAP = 4;
export const DEFAULT_WALL_HEIGHT = 4.5;

export type DecorTemplate = 'coins' | 'sculpture' | 'salon' | 'galerie' | 'niches' | 'epure';

export const TEMPLATES: readonly DecorTemplate[] = ['coins', 'sculpture', 'salon', 'galerie', 'niches', 'epure'];

export interface DecorMemory {
  counts: Map<string, number>;
  previous: ReadonlySet<string>;
  previousTemplate: DecorTemplate | null;
}

export function createDecorMemory(): DecorMemory {
  return { counts: new Map(), previous: new Set(), previousTemplate: null };
}

export interface RoomDecorOptions {
  seed: number;
  focus?: { x: number; z: number };
  memory?: DecorMemory;
  wallHeight?: number;
}

export interface RoomDecorPlan {
  template: DecorTemplate;
  items: DecorItem[];
}

class Chooser {
  readonly used = new Set<string>();
  private readonly random: () => number;
  private readonly memory: DecorMemory;

  constructor(random: () => number, memory: DecorMemory) {
    this.random = random;
    this.memory = memory;
  }

  private shared(): number {
    let count = 0;
    for (const model of this.used) if (this.memory.previous.has(model)) count++;
    return count;
  }

  private allowed(model: string): boolean {
    if (this.used.has(model)) return false;
    if ((this.memory.counts.get(model) ?? 0) >= PROMOTION_CAP) return false;
    return !this.memory.previous.has(model) || this.shared() < 1;
  }

  candidates(pool: readonly string[]): string[] {
    const list = pool.filter((model) => this.allowed(model));
    for (let index = list.length - 1; index > 0; index--) {
      const other = Math.floor(this.random() * (index + 1));
      [list[index], list[other]] = [list[other], list[index]];
    }
    return list;
  }

  commit(model: string): void {
    this.used.add(model);
    this.memory.counts.set(model, (this.memory.counts.get(model) ?? 0) + 1);
  }
}

const CORNERS: readonly (readonly [number, number])[] = [
  [-1, 1],
  [1, 1],
  [-1, -1],
  [1, -1],
];

export function planRoomDecor(context: DecorContext, options: RoomDecorOptions): DecorItem[] {
  return planRoomDecorDetailed(context, options).items;
}

export function planRoomDecorDetailed(context: DecorContext, options: RoomDecorOptions): RoomDecorPlan {
  const placer = new Placer(context);
  const zone = placer.area;
  const random = seededRandom(options.seed);
  const memory = options.memory ?? createDecorMemory();
  const chooser = new Chooser(random, memory);
  const { bounds } = context;
  const centerX = (zone.minX + zone.maxX) / 2;
  const centerZ = (zone.minZ + zone.maxZ) / 2;
  const spanX = zone.maxX - zone.minX;
  const spanZ = zone.maxZ - zone.minZ;
  const roomy = spanX >= 5 && spanZ >= 5;
  const focus = options.focus ?? { x: centerX, z: zone.minZ };
  const wallHeight = options.wallHeight ?? DEFAULT_WALL_HEIGHT;

  const put = (pool: readonly string[], build: (model: string) => DecorItem): DecorItem | null => {
    for (const model of chooser.candidates(pool)) {
      const item = build(model);
      if (placer.add(item)) {
        chooser.commit(model);
        return item;
      }
    }
    return null;
  };

  const corner = (sx: number, sz: number) => put(CORNER_POOL, (model) => snapped(model, zone, { sx, sz }, centerX, centerZ));
  const pickCorners = (count: number): void => {
    const start = Math.floor(random() * 4);
    for (let index = 0; index < count; index++) {
      const [sx, sz] = CORNERS[(start + index * (count === 2 ? 3 : 1)) % 4];
      corner(sx, sz);
    }
  };
  const sideTarget = (): { x: number; z: number } => {
    const targets = [focus, { x: centerX, z: bounds.north }, { x: centerX, z: bounds.south }, { x: bounds.west, z: centerZ }, { x: bounds.east, z: centerZ }];
    return random() < 0.55 ? focus : targets[1 + Math.floor(random() * 4)];
  };

  const previous = memory.previousTemplate;
  let pick = TEMPLATES[Math.floor(random() * TEMPLATES.length)];
  if (pick === previous) pick = TEMPLATES[(TEMPLATES.indexOf(pick) + 1 + Math.floor(random() * (TEMPLATES.length - 1))) % TEMPLATES.length];
  if (!roomy && pick !== 'epure' && pick !== 'coins') pick = random() < 0.5 ? 'coins' : 'epure';
  if (pick === 'niches' && spanZ < 6.5) pick = 'galerie';

  if (pick === 'coins') {
    pickCorners(4);
    if (roomy && random() < 0.85) {
      const target = sideTarget();
      put(SEAT_POOL, (model) => makeItem(model, centerX, centerZ, target.x, target.z));
    }
  } else if (pick === 'sculpture') {
    put(CENTER_POOL, (model) => makeItem(model, centerX, centerZ, focus.x, focus.z));
    pickCorners(2);
  } else if (pick === 'salon') {
    const gap = 1.8;
    const left = put(SEAT_POOL, (model) => makeItem(model, centerX - gap, centerZ, centerX + gap, centerZ));
    if (left) put(SEAT_POOL, (model) => makeItem(model, centerX + gap, centerZ, centerX - gap, centerZ));
    put(CENTER_POOL, (model) => makeItem(model, centerX, centerZ, focus.x, focus.z));
    pickCorners(2);
  } else if (pick === 'galerie') {
    const alongX = random() < 0.5;
    const sign = random() < 0.5 ? -1 : 1;
    const spread = Math.min(3.4, ((alongX ? spanX : spanZ) - 2) / 2);
    for (const step of [-1, 0, 1]) {
      put(EDGE_POOL, (model) =>
        alongX
          ? snapped(model, zone, { x: centerX + step * spread, sz: sign }, centerX, centerZ)
          : snapped(model, zone, { z: centerZ + step * spread, sx: sign }, centerX, centerZ),
      );
    }
    pickCorners(2);
  } else if (pick === 'niches') {
    for (const sx of [-1, 1]) {
      put(EDGE_POOL, (model) => snapped(model, zone, { sx, z: centerZ }, centerX, centerZ));
      for (const offset of [-2, 2]) put(CORNER_POOL, (model) => snapped(model, zone, { sx, z: centerZ + offset }, centerX, centerZ));
    }
  } else {
    pickCorners(2);
    if (roomy && random() < 0.5) {
      const target = sideTarget();
      put(SEAT_POOL, (model) => makeItem(model, centerX, centerZ, target.x, target.z));
    }
  }

  if (random() < 0.5) {
    put(CEILING_POOL, (model) => ({ ...makeItem(model, (bounds.west + bounds.east) / 2, (bounds.north + bounds.south) / 2, 0, 0), elevation: wallHeight - DECOR[model].height }));
  }

  const freeWalls = (['nord', 'sud', 'ovest', 'est'] as const).filter((wall) => !context.artWalls.includes(wall));
  const wanted = random() < 0.7 ? (random() < 0.4 ? 2 : 1) : 0;
  for (let index = 0; index < wanted && freeWalls.length > 0; index++) {
    const wall = freeWalls[Math.floor(random() * freeWalls.length)];
    for (let attempt = 0; attempt < 4; attempt++) {
      const along = 0.15 + random() * 0.7;
      const done = put(WALL_POOL, (model) => onWall(model, wall, along, bounds));
      if (done) break;
    }
  }

  memory.previous = new Set(chooser.used);
  memory.previousTemplate = pick;
  return { template: pick, items: placer.items };
}

export function onWall(model: string, wall: WallId, along: number, bounds: RoomBounds): DecorItem {
  const depth = DECOR[model].halfZ;
  const lengthX = bounds.east - bounds.west;
  const lengthZ = bounds.south - bounds.north;
  if (wall === 'nord') return makeItem(model, bounds.west + along * lengthX, bounds.north + depth, bounds.west + along * lengthX, bounds.north + depth + 1);
  if (wall === 'sud') return makeItem(model, bounds.west + along * lengthX, bounds.south - depth, bounds.west + along * lengthX, bounds.south - depth - 1);
  if (wall === 'ovest') return makeItem(model, bounds.west + depth, bounds.north + along * lengthZ, bounds.west + depth + 1, bounds.north + along * lengthZ);
  return makeItem(model, bounds.east - depth, bounds.north + along * lengthZ, bounds.east - depth - 1, bounds.north + along * lengthZ);
}
