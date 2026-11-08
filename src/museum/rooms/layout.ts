import type { Artwork } from '../artworks/artworksData';
import { frameWidthFor, horizontalExtent } from '../artworks/createArtwork';
import { CLOCKWISE, runsAlongX, WALL_AXES, type WallId } from '../scene/Room';

const OPPOSITE: Record<WallId, WallId> = { nord: 'sud', sud: 'nord', est: 'ovest', ovest: 'est' };
const WALL_MARGIN = 0.8;
const INTRO_MAX_HEIGHT = 3.2;

export interface PlacedArtwork {
  artwork: Artwork;
  wall: WallId;
  position: number;
  centerHeight: number;
}

export interface RoomLayout {
  width: number;
  depth: number;
  artWalls: WallId[];
  placed: PlacedArtwork[];
}

export interface LayoutOptions {
  minSize: number;
  minGap: number;
  height: number;
  defaultCenterHeight: number;
  minBottom: number;
}

export interface RoomPassage {
  entrance: WallId;
  exit?: WallId;
}

export interface WallPlan {
  passage: RoomPassage;
  walls: Map<WallId, Artwork[]>;
  heights: Map<Artwork, number>;
  width: number;
  depth: number;
}

const MIN_TOP_CLEARANCE = 0.5;
const MIN_BOTTOM = 0.3;

export function planWalls(artworks: readonly Artwork[], passage: RoomPassage, options: LayoutOptions): WallPlan {
  const start = CLOCKWISE.indexOf(passage.entrance);
  const free = [1, 2, 3].map((step) => CLOCKWISE[(start + step) % CLOCKWISE.length]).filter((wall) => wall !== passage.exit);
  const walls = new Map(free.map((wall) => [wall, [] as Artwork[]]));
  const used = new Map(free.map((wall) => [wall, 0]));
  const heights = new Map<Artwork, number>();

  const hung = artworks.filter((artwork) => {
    const centerHeight = centerHeightFor(artwork, options);
    if (centerHeight === null) console.warn(`Tableau "${artwork.id}" non accroché : trop haut pour des salles de ${options.height} m`);
    else heights.set(artwork, centerHeight);
    return centerHeight !== null;
  });
  for (const artwork of [...hung].sort((a, b) => footprint(b) - footprint(a))) {
    const wall = free.reduce((best, wall) => (used.get(wall)! < used.get(best)! ? wall : best));
    walls.get(wall)!.push(artwork);
    used.set(wall, used.get(wall)! + footprint(artwork) + options.minGap);
  }
  for (const list of walls.values()) list.sort((a, b) => hung.indexOf(a) - hung.indexOf(b));

  const needed = (list: readonly Artwork[]) => list.reduce((sum, artwork) => sum + footprint(artwork), 0) + (list.length + 1) * options.minGap;
  let width = options.minSize;
  let depth = options.minSize;
  for (const [wall, list] of walls) {
    if (runsAlongX(wall)) width = Math.max(width, needed(list));
    else depth = Math.max(depth, needed(list));
  }
  return { passage, walls, heights, width, depth };
}

export function fitToWall(artwork: Artwork, length: number, options: Pick<LayoutOptions, 'height'>): Artwork {
  const ratio = artwork.width / artwork.height;
  let height = Math.min(options.height - 1.5, INTRO_MAX_HEIGHT);
  let width = height * ratio;
  const room = length - 2 * WALL_MARGIN;
  for (let pass = 0; pass < 4; pass++) {
    const extent = horizontalExtent({ width, height, role: artwork.role });
    const total = extent.left + extent.right;
    if (total <= room) break;
    width -= total - room;
    height = width / ratio;
  }
  return { ...artwork, width, height };
}

export function planIntro(artworks: readonly Artwork[], passage: RoomPassage, options: LayoutOptions): WallPlan {
  const start = CLOCKWISE.indexOf(passage.entrance);
  const free = [1, 2, 3].map((step) => CLOCKWISE[(start + step) % CLOCKWISE.length]).filter((wall) => wall !== passage.exit);
  const facing = OPPOSITE[passage.entrance];
  const first = free.includes(facing) ? facing : free[0];
  const others = free.filter((wall) => wall !== first);
  const second = others.find((wall) => OPPOSITE[wall] === first) ?? others[0];

  const walls = new Map<WallId, Artwork[]>();
  const heights = new Map<Artwork, number>();
  for (const [wall, artwork] of [
    [first, artworks[0]],
    [second, artworks[1]],
  ] as const) {
    if (!wall || !artwork) continue;
    const fitted = fitToWall(artwork, options.minSize, options);
    const centerHeight = centerHeightFor(fitted, options);
    if (centerHeight === null) continue;
    heights.set(fitted, centerHeight);
    walls.set(wall, [fitted]);
  }
  return { passage, walls, heights, width: options.minSize, depth: options.minSize };
}

export function placeArtworks(plan: WallPlan, width: number, depth: number): RoomLayout {
  const placed: PlacedArtwork[] = [];
  for (const [wall, list] of plan.walls) {
    const length = runsAlongX(wall) ? width : depth;
    const ordered = dateDirection(wall, plan.passage) > 0 ? list : [...list].reverse();
    const free = length - ordered.reduce((sum, artwork) => sum + footprint(artwork), 0);
    const gap = free / (ordered.length + 1);
    let x = -length / 2 + gap;
    for (const artwork of ordered) {
      const extent = horizontalExtent(artwork);
      placed.push({ artwork, wall, position: x + extent.left, centerHeight: plan.heights.get(artwork)! });
      x += footprint(artwork) + gap;
    }
  }
  return { width, depth, artWalls: [...plan.walls.keys()], placed };
}

function dateDirection(wall: WallId, { entrance, exit }: RoomPassage): number {
  const right = WALL_AXES[wall].right;
  const inward = right.dot(WALL_AXES[entrance].normal);
  if (inward !== 0) return Math.sign(inward);
  return exit ? Math.sign(-right.dot(WALL_AXES[exit].normal)) || 1 : 1;
}

function footprint(artwork: Artwork): number {
  const extent = horizontalExtent(artwork);
  return extent.left + extent.right;
}

export function centerHeightFor(artwork: Artwork, options: LayoutOptions): number | null {
  const halfOuterHeight = artwork.height / 2 + frameWidthFor(artwork);
  const preferred = Math.max(options.defaultCenterHeight, options.minBottom + halfOuterHeight);
  const highest = options.height - MIN_TOP_CLEARANCE - halfOuterHeight;
  const center = Math.min(preferred, highest);
  return center - halfOuterHeight < MIN_BOTTOM ? null : center;
}
