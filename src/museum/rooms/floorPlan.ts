import type { RoomBounds, WallId } from '../scene/Room';
import { placeArtworks, planIntro, planWalls, type LayoutOptions, type RoomLayout } from './layout';
import type { RoomPlan } from './plan';

export interface PlacedRoom {
  bounds: RoomBounds;
  doors: { previous?: WallId; next?: WallId };
  layout: RoomLayout;
}

interface Cell {
  column: number;
  row: number;
}

export function planFloor(plans: readonly RoomPlan[], options: LayoutOptions & { wallThickness: number }): PlacedRoom[] {
  if (plans.length === 0) return [];
  const rows = Math.ceil(Math.sqrt(plans.length));
  const cells: Cell[] = plans.map((_, index) => {
    const column = Math.floor(index / rows);
    const step = index % rows;
    return { column, row: column % 2 === 0 ? step : rows - 1 - step };
  });

  const rooms = plans.map((plan, index) => {
    const cell = cells[index];
    const previous = index > 0 ? sideTowards(cell, cells[index - 1]) : undefined;
    const next = index < plans.length - 1 ? sideTowards(cell, cells[index + 1]) : undefined;
    const passage = { entrance: previous ?? 'sud', exit: next };
    const walls = plan.kind === 'intro' ? planIntro(plan.artworks, passage, options) : planWalls(plan.artworks, passage, options);
    return { cell, doors: { previous, next }, walls };
  });

  const widths: number[] = [];
  const depths: number[] = [];
  for (const { cell, walls } of rooms) {
    widths[cell.column] = Math.max(widths[cell.column] ?? 0, walls.width);
    depths[cell.row] = Math.max(depths[cell.row] ?? 0, walls.depth);
  }
  const wests = [-widths[0] / 2];
  for (const width of widths) wests.push(wests[wests.length - 1] + width + options.wallThickness);
  const souths = [0];
  for (const depth of depths) souths.push(souths[souths.length - 1] - depth - options.wallThickness);

  return rooms.map(({ cell, doors, walls }) => {
    const width = widths[cell.column];
    const depth = depths[cell.row];
    const west = wests[cell.column];
    const south = souths[cell.row];
    return { bounds: { west, east: west + width, south, north: south - depth }, doors, layout: placeArtworks(walls, width, depth) };
  });
}

function sideTowards(from: Cell, to: Cell): WallId {
  if (to.row > from.row) return 'nord';
  if (to.row < from.row) return 'sud';
  return to.column > from.column ? 'est' : 'ovest';
}
