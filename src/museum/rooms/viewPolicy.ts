export const VIEW_KEEP_MS = 5000;
export const VIEW_DROP_MS = 8000;
export const VIEW_INTERVAL_MS = 250;

export type RoomLevel = 'furnished' | 'shell' | 'none';

export interface LevelParams {
  buildRadius: number;
  shellRadius: number;
}

export function isSeen(now: number, lastSeen: number, keep = VIEW_KEEP_MS): boolean {
  return now - lastSeen <= keep;
}

export function levelFor(distance: number, seen: boolean, params: LevelParams): RoomLevel {
  if (distance === 0) return 'furnished';
  if (distance <= params.buildRadius && seen) return 'furnished';
  if (distance <= 1) return 'shell';
  if (distance <= params.shellRadius && seen) return 'shell';
  return 'none';
}

export function wantsImages(level: RoomLevel, distance: number, seen: boolean, imageRadius: number): boolean {
  return level === 'furnished' && (distance === 0 || (distance <= imageRadius && seen));
}

export function extraWanted(now: number, lastSeen: number, forced: boolean): boolean {
  return forced || now - lastSeen <= VIEW_DROP_MS;
}
