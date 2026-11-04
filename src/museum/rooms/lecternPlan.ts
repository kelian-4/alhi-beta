import type { RoomBounds } from '../scene/Room';

export interface LecternSpot {
  x: number;
  z: number;
  rotY: number;
  radius: number;
}

export const LECTERN_SPACING = 2.6;
export const LECTERN_RADIUS = 0.45;
const ROW_OFFSET = 1.8;

export function planLecterns(bounds: RoomBounds, count: number): LecternSpot[] {
  const z = (bounds.north + bounds.south) / 2 + ROW_OFFSET;
  return Array.from({ length: count }, (_, index) => ({
    x: (index - (count - 1) / 2) * LECTERN_SPACING,
    z,
    rotY: 0,
    radius: LECTERN_RADIUS,
  }));
}
