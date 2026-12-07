import { BENCH_POOL, CEILING_POOL, CENTER_POOL, CHAIR_POOL, CORNER_POOL, DECOR, EDGE_POOL, TABLE_POOL, WALL_POOL, type Mount } from '../data/decor.ts';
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
  artSpans?: readonly ArtSpan[];
}

export interface ArtSpan {
  wall: WallId;
  from: number;
  to: number;
}

export const ROPE_CLEARANCE = 0.5;
export const WALL_CLEARANCE = 0.4;
export const DOOR_DEPTH = 2.2;
export const DECOR_DOOR_DEPTH = 4;
export const SHADOW_DEPTH = 3.2;
export const SHADOW_MARGIN = 0.4;
export const PATH_MARGIN = 0.4;
const DOOR_SIDE = 0.15;
const ITEM_GAP = 0.1;
const WALL_DOOR_GAP = 1;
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

export function doorPoint(opening: Opening, bounds: RoomBounds): { x: number; z: number } {
  const centerX = (bounds.west + bounds.east) / 2;
  const centerZ = (bounds.north + bounds.south) / 2;
  const { wall, offset } = opening;
  if (wall === 'nord') return { x: centerX + offset, z: bounds.north };
  if (wall === 'sud') return { x: centerX - offset, z: bounds.south };
  if (wall === 'est') return { x: bounds.east, z: centerZ + offset };
  return { x: bounds.west, z: centerZ - offset };
}

export function doorClearances(context: DecorContext, depth = DOOR_DEPTH): Rect[] {
  const { bounds, openings, doorWidth } = context;
  const half = doorWidth / 2 + DOOR_SIDE;
  return openings.map((opening) => {
    const { x, z } = doorPoint(opening, bounds);
    if (opening.wall === 'nord') return { minX: x - half, maxX: x + half, minZ: bounds.north, maxZ: bounds.north + depth };
    if (opening.wall === 'sud') return { minX: x - half, maxX: x + half, minZ: bounds.south - depth, maxZ: bounds.south };
    if (opening.wall === 'ovest') return { minX: bounds.west, maxX: bounds.west + depth, minZ: z - half, maxZ: z + half };
    return { minX: bounds.east - depth, maxX: bounds.east, minZ: z - half, maxZ: z + half };
  });
}

export function pathways(context: DecorContext): Rect[] {
  const { bounds, openings, doorWidth } = context;
  const half = doorWidth / 2 + PATH_MARGIN;
  const out: Rect[] = [];
  openings.forEach((first, index) => {
    for (const second of openings.slice(index + 1)) {
      const sameAxis = (first.wall === 'nord' && second.wall === 'sud') || (first.wall === 'sud' && second.wall === 'nord');
      const sameAxisSide = (first.wall === 'est' && second.wall === 'ovest') || (first.wall === 'ovest' && second.wall === 'est');
      if (!sameAxis && !sameAxisSide) continue;
      const a = doorPoint(first, bounds);
      const b = doorPoint(second, bounds);
      out.push({ minX: Math.min(a.x, b.x) - half, maxX: Math.max(a.x, b.x) + half, minZ: Math.min(a.z, b.z), maxZ: Math.max(a.z, b.z) });
    }
  });
  return out;
}

export interface PlacedSpan {
  wall: WallId;
  position: number;
  artwork: unknown;
}

export function artSpansOf<T extends PlacedSpan>(placed: readonly T[], bounds: RoomBounds, extent: (item: T) => { left: number; right: number }): ArtSpan[] {
  const centerX = (bounds.west + bounds.east) / 2;
  const centerZ = (bounds.north + bounds.south) / 2;
  const byWall = new Map<WallId, ArtSpan>();
  for (const item of placed) {
    const { left, right } = extent(item);
    const low = item.position - left;
    const high = item.position + right;
    const [from, to] =
      item.wall === 'nord' ? [centerX + low, centerX + high]
      : item.wall === 'sud' ? [centerX - high, centerX - low]
      : item.wall === 'est' ? [centerZ + low, centerZ + high]
      : [centerZ - high, centerZ - low];
    const known = byWall.get(item.wall);
    byWall.set(item.wall, known ? { wall: item.wall, from: Math.min(known.from, from), to: Math.max(known.to, to) } : { wall: item.wall, from, to });
  }
  return [...byWall.values()];
}

export function artShadows(context: DecorContext): Rect[] {
  const { bounds } = context;
  return (context.artSpans ?? []).map(({ wall, from, to }) => {
    const low = Math.min(from, to) - SHADOW_MARGIN;
    const high = Math.max(from, to) + SHADOW_MARGIN;
    if (wall === 'nord') return { minX: low, maxX: high, minZ: bounds.north, maxZ: bounds.north + SHADOW_DEPTH };
    if (wall === 'sud') return { minX: low, maxX: high, minZ: bounds.south - SHADOW_DEPTH, maxZ: bounds.south };
    if (wall === 'ovest') return { minX: bounds.west, maxX: bounds.west + SHADOW_DEPTH, minZ: low, maxZ: high };
    return { minX: bounds.east - SHADOW_DEPTH, maxX: bounds.east, minZ: low, maxZ: high };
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

  constructor(context: DecorContext, strict: boolean) {
    this.zone = visitorZone(context);
    this.doors = doorClearances(context);
    this.blocked = strict
      ? [...doorClearances(context, DECOR_DOOR_DEPTH), ...pathways(context), ...artShadows(context), ...(context.obstacles ?? [])]
      : [...this.doors, ...(context.obstacles ?? [])];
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
  const placer = new Placer(context, false);
  const zone = placer.area;
  const middleZ = (bounds.north + bounds.south) / 2;

  for (const sx of [-1, 1]) placer.add(snapped('vase-vert', zone, { sx, sz: -1 }, 0, bounds.south));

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

  placer.add(snapped('banc-pierre', zone, { sx: 1, z: middleZ }, bounds.east, middleZ));
  if (openings.some((opening) => opening.wall === 'ovest')) {
    const doorZ = (bounds.north + bounds.south) / 2;
    for (const offset of [-2.4, 2.4]) placer.add(snapped('banc-pierre', zone, { sx: -1, z: doorZ + offset }, bounds.east, doorZ + offset));
  } else {
    placer.add(snapped('banc-pierre', zone, { sx: -1, z: middleZ }, bounds.west, middleZ));
  }
  return placer.items;
}

export const PROMOTION_CAP = 3;
export const STATUE_CAP = 1;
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

  private hasStatue(): boolean {
    for (const model of this.used) if (DECOR[model].statue) return true;
    return false;
  }

  private shared(): number {
    let count = 0;
    for (const model of this.used) if (this.memory.previous.has(model)) count++;
    return count;
  }

  private allowed(model: string): boolean {
    if (this.used.has(model)) return false;
    const cap = DECOR[model].statue ? STATUE_CAP : PROMOTION_CAP;
    if ((this.memory.counts.get(model) ?? 0) >= cap) return false;
    if (DECOR[model].statue && this.hasStatue()) return false;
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
  const placer = new Placer(context, true);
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
  const bench = (): DecorItem | null => {
    const spans = (context.artSpans ?? []).map((span) => ({ wall: span.wall, mid: (span.from + span.to) / 2, length: Math.abs(span.to - span.from) }));
    spans.sort((first, second) => second.length - first.length);
    const view = spans[0];
    if (!view) return null;
    return put(BENCH_POOL, (model) => benchFacing(model, view.wall, view.mid, bounds));
  };
  const lounge = (): void => {
    const table = put(TABLE_POOL, (model) => makeItem(model, centerX, centerZ, focus.x, focus.z));
    if (!table) return;
    for (const side of [-1, 1]) put(CHAIR_POOL, (model) => chairBeside(model, table, side));
  };

  const previous = memory.previousTemplate;
  let pick = TEMPLATES[Math.floor(random() * TEMPLATES.length)];
  if (pick === previous) pick = TEMPLATES[(TEMPLATES.indexOf(pick) + 1 + Math.floor(random() * (TEMPLATES.length - 1))) % TEMPLATES.length];
  if (!roomy && pick !== 'epure' && pick !== 'coins') pick = random() < 0.5 ? 'coins' : 'epure';
  if (pick === 'niches' && spanZ < 6.5) pick = 'galerie';

  if (pick === 'coins') {
    pickCorners(4);
    if (roomy && random() < 0.85) bench();
  } else if (pick === 'sculpture') {
    put(CENTER_POOL, (model) => makeItem(model, centerX, centerZ, focus.x, focus.z));
    pickCorners(2);
  } else if (pick === 'salon') {
    lounge();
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
    if (roomy && random() < 0.5) bench();
  }

  if (placer.items.filter((item) => item.mount === 'floor').length < 2) pickCorners(4);

  if (random() < 0.5) {
    put(CEILING_POOL, (model) => ({ ...makeItem(model, (bounds.west + bounds.east) / 2, (bounds.north + bounds.south) / 2, 0, 0), elevation: wallHeight - DECOR[model].height }));
  }

  const freeWalls = (['nord', 'sud', 'ovest', 'est'] as const).filter((wall) => !context.artWalls.includes(wall) && !context.openings.some((opening) => opening.wall === wall));
  if (freeWalls.length > 0 && random() < 0.7) {
    const wall = freeWalls[Math.floor(random() * freeWalls.length)];
    put(WALL_POOL, (model) => onWall(model, wall, 0.5, bounds));
  }

  memory.previous = new Set(chooser.used);
  memory.previousTemplate = pick;
  return { template: pick, items: placer.items };
}

export const BENCH_MARGIN = 0.12;
export const CHAIR_MARGIN = 0.15;

export function benchFacing(model: string, wall: WallId, mid: number, bounds: RoomBounds): DecorItem {
  const reach = (item: DecorItem) => (wall === 'nord' || wall === 'sud' ? item.hz : item.hx) + SHADOW_DEPTH + BENCH_MARGIN;
  if (wall === 'nord') return makeItem(model, mid, bounds.north + reach(makeItem(model, mid, bounds.north + 4, mid, bounds.north)), mid, bounds.north);
  if (wall === 'sud') return makeItem(model, mid, bounds.south - reach(makeItem(model, mid, bounds.south - 4, mid, bounds.south)), mid, bounds.south);
  if (wall === 'ovest') return makeItem(model, bounds.west + reach(makeItem(model, bounds.west + 4, mid, bounds.west, mid)), mid, bounds.west, mid);
  return makeItem(model, bounds.east - reach(makeItem(model, bounds.east - 4, mid, bounds.east, mid)), mid, bounds.east, mid);
}

export function chairBeside(model: string, table: DecorItem, side: number): DecorItem {
  const probe = makeItem(model, table.x + side * 3, table.z, table.x, table.z);
  const x = table.x + side * (table.hx + probe.hx + CHAIR_MARGIN);
  return makeItem(model, x, table.z, table.x, table.z);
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

export function limitDecor(items: readonly DecorItem[], max: number): DecorItem[] {
  if (items.length <= max) return [...items];
  const rank = (item: DecorItem): number => (item.mount === 'floor' ? 0 : item.mount === 'ceiling' ? 1 : 2);
  const keep = new Set(
    items
      .map((item, index) => ({ item, index }))
      .sort((a, b) => rank(a.item) - rank(b.item) || a.index - b.index)
      .slice(0, Math.max(0, max))
      .map((entry) => entry.index),
  );
  return items.filter((_, index) => keep.has(index));
}
