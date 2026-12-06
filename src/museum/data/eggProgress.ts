import { LIBRARY_EGGS } from './libraryEggs.ts';

const FOUND_KEY = 'ali-musee-secrets';
const OPENS_KEY = 'ali-musee-ouvertures';

export type EggStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function browserStorage(): EggStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readJson(storage: EggStorage | null, key: string): unknown {
  if (!storage) return null;
  try {
    return JSON.parse(storage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export function readFound(storage: EggStorage | null): Set<number> {
  const raw = readJson(storage, FOUND_KEY);
  const found = new Set<number>();
  if (Array.isArray(raw)) for (const value of raw) if (Number.isInteger(value) && value >= 0 && value < LIBRARY_EGGS.length) found.add(value);
  return found;
}

export function saveFound(storage: EggStorage | null, found: ReadonlySet<number>): void {
  try {
    storage?.setItem(FOUND_KEY, JSON.stringify([...found].sort((a, b) => a - b)));
  } catch {
    return;
  }
}

export function bumpOpens(storage: EggStorage | null, index: number): number {
  const raw = readJson(storage, OPENS_KEY);
  const counts: Record<string, number> = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...(raw as Record<string, number>) } : {};
  const previous = Number.isInteger(counts[index]) && counts[index] > 0 ? counts[index] : 0;
  const next = Math.min(previous + 1, 9999);
  counts[index] = next;
  try {
    storage?.setItem(OPENS_KEY, JSON.stringify(counts));
  } catch {
    return next;
  }
  return next;
}
