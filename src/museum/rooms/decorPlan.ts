import { DECOR } from '../data/decor.ts';
import type { Opening, RoomBounds, WallId } from '../scene/Room';

export interface DecorItem {
  model: string;
  x: number;
  z: number;
  rotY: number;
  height: number;
  plinth: number;
  plinthWidth: number;
  radius: number;
}

export interface DecorInput {
  bounds: RoomBounds;
  openings: readonly Opening[];
  artWalls: readonly WallId[];
  barrierDistance: number;
}

const SIDE_MARGIN = 0.9;
const WALL_GAP = 0.5;
const STATUE_ROW = 1.1;

function facing(x: number, z: number, targetX: number, targetZ: number): number {
  return Math.atan2(targetX - x, targetZ - z);
}

function item(model: string, x: number, z: number, targetX: number, targetZ: number): DecorItem {
  const spec = DECOR[model];
  return {
    model,
    x,
    z,
    rotY: facing(x, z, targetX, targetZ) + spec.yaw,
    height: spec.height,
    plinth: spec.plinth?.height ?? 0,
    plinthWidth: spec.plinth?.width ?? 0,
    radius: spec.radius,
  };
}

export function planDecor(input: DecorInput): DecorItem[] {
  const { bounds, openings, artWalls, barrierDistance } = input;
  const margin = barrierDistance + SIDE_MARGIN;
  const zone = {
    minX: bounds.west + (artWalls.includes('ovest') ? margin : SIDE_MARGIN),
    maxX: bounds.east - (artWalls.includes('est') ? margin : SIDE_MARGIN),
    maxZ: bounds.south - (artWalls.includes('sud') ? margin : SIDE_MARGIN),
  };
  const width = bounds.east - bounds.west;
  const middleZ = (bounds.north + bounds.south) / 2;
  const items: DecorItem[] = [];

  items.push(item('statue-grecque-1', zone.minX + 0.2, bounds.north + STATUE_ROW, 0, bounds.south));
  items.push(item('statue-grecque-2', zone.maxX - 0.2, bounds.north + STATUE_ROW, 0, bounds.south));

  const doors = openings.filter((opening) => opening.wall === 'nord').sort((a, b) => a.offset - b.offset);
  for (let index = 0; index + 1 < doors.length; index++) {
    items.push(item('plante', (doors[index].offset + doors[index + 1].offset) / 2, bounds.north + WALL_GAP, 0, bounds.south));
  }

  const bustX = Math.min(width * 0.27, zone.maxX - 0.6);
  items.push(item('buste-anubis', -bustX, middleZ - 0.2, 0, bounds.south));
  items.push(item('buste-bastet', bustX, middleZ - 0.2, 0, bounds.south));

  items.push(item('amphore', zone.minX + 0.1, zone.maxZ - 0.1, 0, middleZ));
  items.push(item('amphore', zone.maxX - 0.1, zone.maxZ - 0.1, 0, middleZ));
  return items;
}
