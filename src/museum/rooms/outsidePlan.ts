import { DECOR } from '../data/decor.ts';
import type { RoomBounds } from '../scene/Room';
import { makeItem, rectOf, type DecorItem, type Rect } from './decorPlan.ts';

export const PLAZA_Y = -0.5;
export const GRASS_Y = -0.52;
export const LANDING_DEPTH = 3;
export const STEP_COUNT = 3;
export const STEP_DEPTH = 0.4;
export const STEP_RISE = 0.16;
export const PORCH_HALF_WIDTH = 3.4;
export const PORCH_BEAM_BOTTOM = 4;
export const NEAR_FIELD = 8;
export const PLAZA_HALF_WIDTH = 9;
export const PLAZA_START = 4.2;
export const PLAZA_END = 30;
export const GATE_DEPTH = 26;
export const ROAD_START = 28;
export const ROAD_END = 40;
export const GROUND_RADIUS = 88;
export const SCHOOL_NAME = 'AFRICA LEADERSHIP HIGHER INSTITUTE';

export type BoxKind = 'stone' | 'step' | 'dark';

export interface OutsideBox {
  name: string;
  kind: BoxKind;
  min: [number, number, number];
  max: [number, number, number];
}

export interface OutsideSign {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  text: string;
}

export interface OutsideInput {
  bounds: RoomBounds;
  doorX: number;
  doorWidth: number;
  wallThickness: number;
  wallHeight: number;
}

export interface OutsidePlan {
  frontZ: number;
  doorX: number;
  items: DecorItem[];
  boxes: OutsideBox[];
  plaza: Rect;
  grass: Rect;
  road: Rect;
  sign: OutsideSign;
}

function scaled(model: string, x: number, z: number, facing: { x: number; z: number }, height: number, elevation: number): DecorItem {
  const item = makeItem(model, x, z, facing.x, facing.z);
  const k = height / DECOR[model].height;
  return { ...item, height, hx: item.hx * k, hz: item.hz * k, elevation };
}

export function planOutside(input: OutsideInput): OutsidePlan {
  const { bounds, doorX: x0, wallThickness, wallHeight } = input;
  const zs = bounds.south + wallThickness;
  const items: DecorItem[] = [];
  const south = (x: number, z: number) => ({ x, z: z + 1 });
  const toAxis = (_x: number, z: number) => ({ x: x0, z });
  const add = (model: string, dx: number, d: number, height: number, elevation: number, facing?: (x: number, z: number) => { x: number; z: number }) => {
    const x = x0 + dx;
    const z = zs + d;
    items.push(scaled(model, x, z, (facing ?? south)(x, z), height, elevation));
  };

  for (const side of [-1, 1]) {
    add('pot-plante', side * 1.6, 1.6, 0.9, 0);
    add('colonne-fine', side * 2.6, 0.9, PORCH_BEAM_BOTTOM, 0);
    add('colonne-fine', side * 2.6, 2.3, PORCH_BEAM_BOTTOM, 0);
    for (const d of [6, 10, 20]) add('lampadaire', side * 2.8, d, 3.4, PLAZA_Y);
    for (const d of [8.5, 17.5]) add('arbre-petit', side * 6.4, d, 4.5, PLAZA_Y);
    add('banc-pierre', side * 4.2, 12, 0.5, PLAZA_Y, toAxis);
    add('buisson-rond', side * 4.6, 1.5, 1.1, GRASS_Y);
    add('buisson-rond', side * 5.9, 3.2, 1.1, GRASS_Y);
    add('colonne-fine', side * 2.7, GATE_DEPTH, 3.4, PLAZA_Y);
    for (let index = 0; index < 4; index++) add('cloture', side * (3.55 + 1.58 + index * 3.16), GATE_DEPTH, 0.9, PLAZA_Y);
  }
  add('fontaine', 0, 14, 1.5, PLAZA_Y);
  add('arbre-moyen', -12, 9, 7, GRASS_Y);
  add('arbre-moyen', 12.5, 12.5, 7, GRASS_Y);
  add('arbre-grand', -14, 22, 8, GRASS_Y);
  add('arbre-grand', 14.5, 21, 8, GRASS_Y);

  const slab = (name: string, kind: BoxKind, minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number): OutsideBox => ({
    name,
    kind,
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
  });
  const boxes: OutsideBox[] = [slab('palier', 'stone', x0 - PORCH_HALF_WIDTH, x0 + PORCH_HALF_WIDTH, PLAZA_Y, -0.01, zs, zs + LANDING_DEPTH)];
  for (let step = 0; step < STEP_COUNT; step++) {
    boxes.push(slab(`marche-${step}`, 'step', x0 - PORCH_HALF_WIDTH, x0 + PORCH_HALF_WIDTH, PLAZA_Y, -STEP_RISE * (step + 1), zs + LANDING_DEPTH + step * STEP_DEPTH, zs + LANDING_DEPTH + (step + 1) * STEP_DEPTH));
  }
  boxes.push(slab('poutre', 'dark', x0 - 3, x0 + 3, PORCH_BEAM_BOTTOM, PORCH_BEAM_BOTTOM + 0.45, zs + 0.3, zs + 3.3));
  boxes.push(slab('toit', 'dark', x0 - 3.5, x0 + 3.5, PORCH_BEAM_BOTTOM + 0.45, Math.min(wallHeight + 0.25, PORCH_BEAM_BOTTOM + 0.7), zs, zs + 3.7));

  return {
    frontZ: zs,
    doorX: x0,
    items,
    boxes,
    plaza: { minX: x0 - PLAZA_HALF_WIDTH, maxX: x0 + PLAZA_HALF_WIDTH, minZ: zs + PLAZA_START, maxZ: zs + PLAZA_END },
    grass: { minX: x0 - GROUND_RADIUS, maxX: x0 + GROUND_RADIUS, minZ: zs, maxZ: zs + GROUND_RADIUS },
    road: { minX: x0 - 60, maxX: x0 + 60, minZ: zs + ROAD_START, maxZ: zs + ROAD_END },
    sign: { x: x0, y: 2.9, z: zs + GATE_DEPTH, width: 4.4, height: 0.8, text: SCHOOL_NAME },
  };
}

export function itemRects(plan: OutsidePlan): Rect[] {
  return plan.items.map((item) => rectOf(item));
}
