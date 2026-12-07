export interface Tier {
  name: 'basse' | 'moyenne' | 'haute';
  pixelRatio: number;
  antialias: boolean;
  shadows: boolean;
  shadowSize: number;
  anisotropy: number;
  minFrameMs: number;
  dust: boolean;
  spots: number;
  decorMax: number;
}

export const TIERS: Record<'basse' | 'moyenne' | 'haute', Tier>;
export function pickTier(input: { override?: string | null; deviceMemory?: number; cores?: number; shortSide?: number; coarse?: boolean; saveData?: boolean }): Tier;
export function currentTier(): Tier;
export function lowerTier(tier: Tier): Tier;
export function createFrameMonitor(options?: { warmup?: number; window?: number; limitMs?: number }): { push(deltaMs: number): boolean };
