import type { Artwork } from '../artworks/artworksData';
import type { Opening, RoomBounds, WallId } from '../scene/Room';
import { planDecor, type DecorItem } from './decorPlan.ts';
import type { PlacedArtwork, RoomLayout } from './layout';
import { planLecterns, type LecternSpot } from './lecternPlan.ts';

export const DOOR_SPACING = 3.2;
export const HALL_MIN_WIDTH = 16;
export const HALL_MIN_DEPTH = 12;
export const HALL_MARGIN = 4.8;
export const HALL_WALLS: readonly WallId[] = ['sud', 'ovest', 'est'];
const SPAWN_DISTANCE = 2.2;

export interface HallInput {
  doors: readonly { id: string; label: string }[];
  paintings: readonly Artwork[];
  lecterns: readonly Artwork[];
  footprint(artwork: Artwork): number;
  centerHeight(artwork: Artwork): number | null;
  extent(artwork: Artwork): { left: number; right: number };
  minGap: number;
  barrierDistance: number;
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
}

export interface HallSpawn {
  x: number;
  z: number;
  lookX: number;
  lookZ: number;
}

export function planHall(input: HallInput): HallDef {
  const { doors, minGap } = input;

  const used = new Map<WallId, number>(HALL_WALLS.map((wall) => [wall, 0]));
  const lists = new Map<WallId, Artwork[]>(HALL_WALLS.map((wall) => [wall, []]));
  const heights = new Map<Artwork, number>();
  const hung = input.paintings.filter((artwork) => {
    const center = input.centerHeight(artwork);
    if (center !== null) heights.set(artwork, center);
    return center !== null;
  });
  for (const artwork of [...hung].sort((a, b) => input.footprint(b) - input.footprint(a))) {
    const wall = HALL_WALLS.reduce((best, candidate) => (used.get(candidate)! < used.get(best)! ? candidate : best));
    lists.get(wall)!.push(artwork);
    used.set(wall, used.get(wall)! + input.footprint(artwork) + minGap);
  }
  for (const list of lists.values()) list.sort((a, b) => hung.indexOf(a) - hung.indexOf(b));

  const needed = (list: readonly Artwork[]) => list.reduce((sum, artwork) => sum + input.footprint(artwork), 0) + (list.length + 1) * minGap;
  const width = Math.max(HALL_MIN_WIDTH, doors.length * DOOR_SPACING + HALL_MARGIN, needed(lists.get('sud')!));
  const depth = Math.max(HALL_MIN_DEPTH, needed(lists.get('ovest')!), needed(lists.get('est')!));

  const placed: PlacedArtwork[] = [];
  for (const [wall, list] of lists) {
    const length = wall === 'sud' ? width : depth;
    const free = length - list.reduce((sum, artwork) => sum + input.footprint(artwork), 0);
    const gap = free / (list.length + 1);
    let x = -length / 2 + gap;
    for (const artwork of list) {
      placed.push({ artwork, wall, position: x + input.extent(artwork).left, centerHeight: heights.get(artwork)! });
      x += input.footprint(artwork) + gap;
    }
  }

  const openings: Opening[] = doors.map(({ id }, index) => ({
    id,
    wall: 'nord',
    offset: (index - (doors.length - 1) / 2) * DOOR_SPACING,
    leaf: true,
  }));
  const labels = Object.fromEntries(doors.map(({ id, label }) => [id, label]));
  const artWalls = HALL_WALLS.filter((wall) => lists.get(wall)!.length > 0);

  const bounds = { west: -width / 2, east: width / 2, south: depth / 2, north: -depth / 2 };
  return {
    bounds,
    openings,
    labels,
    layout: { width, depth, artWalls: [...artWalls], placed },
    decor: planDecor({ bounds, openings, artWalls, barrierDistance: input.barrierDistance }),
    lecterns: planLecterns(bounds, input.lecterns.length).map((spot, index) => ({ ...spot, artwork: input.lecterns[index] })),
  };
}

export function hallSpawn(hall: HallDef): HallSpawn {
  const { bounds } = hall;
  return { x: 0, z: bounds.south - SPAWN_DISTANCE, lookX: 0, lookZ: bounds.north };
}

export function doorSpawn(hall: HallDef, id: string): HallSpawn {
  const opening = hall.openings.find((item) => item.id === id);
  const x = opening?.offset ?? 0;
  return { x, z: hall.bounds.north + SPAWN_DISTANCE, lookX: x, lookZ: hall.bounds.south };
}
