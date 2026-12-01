export const PALETTE: string[];
export function random(seed: number): () => number;
export function extentOf(w: number, h: number, tilt: number): number;

export interface ShelfBook {
  x: number;
  y: number;
  w: number;
  h: number;
  d: number;
  color: string;
  band: boolean;
  tilt: number;
  seed: number;
  pull: number;
}

export function fillShelfRow(input: {
  seed: number;
  left: number;
  width: number;
  floor: number;
  height: number;
  clearDepth: number;
  reserved?: { from: number; to: number } | null;
}): ShelfBook[];

export const CASE: { width: number; height: number; depth: number; side: number; top: number; base: number; plank: number; rows: number };
export const FRONT_Z: number;
export const round: (n: number) => number;
export function rowGeometry(): { index: number; floor: number; height: number }[];
export function planCaseRows(salt: number, reservedByRow?: Record<number, { from: number; to: number }>): { index: number; floor: number; height: number; books: ShelfBook[] }[];
