import type { Artwork } from '../artworks/artworksData';
import type { Opening, RoomBounds, WallId } from '../scene/Room';
import { planDecor, type DecorItem, type Rect } from './decorPlan.ts';
import type { PlacedArtwork, RoomLayout } from './layout';
import { planLecterns, type LecternSpot } from './lecternPlan.ts';

export const DOOR_MARGIN = 1.4;
export const HALL_MIN_WIDTH = 16;
export const HALL_MIN_DEPTH = 12;
export const HALL_MARGIN = 4.8;
export const EXTERIOR_ID = 'exterieur';
export const LIBRARY_ID = 'bibliotheque';
export const EXTERIOR_MARGIN = 1.2;
const SPAWN_DISTANCE = 2.2;

export interface HallInput {
  doors: readonly { id: string; label: string }[];
  paintings: readonly Artwork[];
  library?: { id: string; label: string };
  fresco?: Artwork;
  lecterns: readonly Artwork[];
  footprint(artwork: Artwork): number;
  centerHeight(artwork: Artwork): number | null;
  extent(artwork: Artwork): { left: number; right: number };
  minGap: number;
  barrierDistance: number;
  doorWidth: number;
}

export interface PlacedLectern extends LecternSpot {
  artwork: Artwork;
}

export interface HallDef {
  bounds: RoomBounds;
  openings: Opening[];
  labels: Record<string, string>;
  layout: RoomLayout;
  decor: DecorItem[];
  lecterns: PlacedLectern[];
  outside: boolean;
  library: boolean;
}

export interface HallSpawn {
  x: number;
  z: number;
  lookX: number;
  lookZ: number;
}

export function doorSpacing(doorWidth: number): number {
  return doorWidth + DOOR_MARGIN;
}

export function planHall(input: HallInput): HallDef {
  const { doors, minGap, doorWidth } = input;
  const spacing = doorSpacing(doorWidth);
  const exteriorGap = doorWidth + 2 * EXTERIOR_MARGIN;

  const heights = new Map<Artwork, number>();
  const hung = input.paintings.filter((artwork) => {
    const center = input.centerHeight(artwork);
    if (center !== null) heights.set(artwork, center);
    return center !== null;
  });
  const left = hung.slice(0, Math.ceil(hung.length / 2));
  const right = hung.slice(left.length);

  const needed = (list: readonly Artwork[]) => list.reduce((sum, artwork) => sum + input.footprint(artwork), 0) + (list.length + 1) * minGap;
  const single = (artwork: Artwork | undefined) => {
    if (!artwork) return null;
    const center = input.centerHeight(artwork);
    if (center === null) return null;
    heights.set(artwork, center);
    return artwork;
  };
  const fresco = single(input.fresco);

  const width = Math.max(HALL_MIN_WIDTH, doors.length * spacing + HALL_MARGIN, 2 * Math.max(needed(left), needed(right)) + exteriorGap);
  const depth = Math.max(HALL_MIN_DEPTH, fresco ? needed([fresco]) : 0);

  const placed: PlacedArtwork[] = [];
  const spread = (list: readonly Artwork[], from: number, to: number) => {
    const free = to - from - list.reduce((sum, artwork) => sum + input.footprint(artwork), 0);
    const gap = free / (list.length + 1);
    let x = from + gap;
    for (const artwork of list) {
      placed.push({ artwork, wall: 'sud', position: x + input.extent(artwork).left, centerHeight: heights.get(artwork)! });
      x += input.footprint(artwork) + gap;
    }
  };
  spread(left, -width / 2, -exteriorGap / 2);
  spread(right, exteriorGap / 2, width / 2);

  const centered = (artwork: Artwork | null, wall: WallId) => {
    if (!artwork) return;
    placed.push({ artwork, wall, position: -input.footprint(artwork) / 2 + input.extent(artwork).left, centerHeight: heights.get(artwork)! });
  };
  centered(fresco, 'est');

  const openings: Opening[] = doors.map(({ id }, index) => ({
    id,
    wall: 'nord',
    offset: (index - (doors.length - 1) / 2) * spacing,
    leaf: true,
  }));
  openings.push({ id: EXTERIOR_ID, wall: 'sud', offset: 0, glass: true });
  const labels: Record<string, string> = Object.fromEntries(doors.map(({ id, label }) => [id, label]));
  if (input.library) {
    openings.push({ id: input.library.id, wall: 'ovest', offset: 0 });
    labels[input.library.id] = input.library.label;
  }
  const artWalls = (['sud', 'ovest', 'est'] as const).filter((wall) => placed.some((item) => item.wall === wall));

  const bounds = { west: -width / 2, east: width / 2, south: depth / 2, north: -depth / 2 };
  const lecterns = planLecterns(bounds, input.lecterns.length).map((spot, index) => ({ ...spot, artwork: input.lecterns[index] }));
  const obstacles: Rect[] = lecterns.map((l) => ({ minX: l.x - l.radius, maxX: l.x + l.radius, minZ: l.z - l.radius, maxZ: l.z + l.radius }));

  return {
    bounds,
    openings,
    labels,
    layout: { width, depth, artWalls: [...artWalls], placed },
    decor: planDecor({ bounds, openings, artWalls, barrierDistance: input.barrierDistance, doorWidth, obstacles }),
    lecterns,
    outside: true,
    library: Boolean(input.library),
  };
}

export function hallSpawn(hall: HallDef): HallSpawn {
  const { bounds } = hall;
  return { x: 0, z: bounds.south - SPAWN_DISTANCE, lookX: 0, lookZ: bounds.north };
}
