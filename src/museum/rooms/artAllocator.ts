import type { Artwork } from '../artworks/artworksData';
import type { Section } from '../data/sections';
import { hashString, seededRandom } from '../utils/random.ts';
import { planRooms, type ArtSupply } from './roomPlans.ts';

export interface AllocationPeriod {
  id: string;
  sections: readonly Section[];
  artworks: readonly Artwork[];
}

export function allocateArt(pool: readonly Artwork[], slots: readonly string[]): Map<string, Artwork> {
  const remaining = [...pool];
  const given = new Map<string, Artwork>();
  for (const slot of slots) {
    if (remaining.length === 0) break;
    if (given.has(slot)) continue;
    const index = Math.floor(seededRandom(hashString(slot))() * remaining.length);
    given.set(slot, remaining.splice(index, 1)[0]);
  }
  return given;
}

export function allocateCatalogArt(pool: readonly Artwork[], periods: readonly AllocationPeriod[], perRoom: number): Map<string, Artwork> {
  const slots: string[] = [];
  for (const period of periods) {
    planRooms(period.artworks, period.sections, perRoom, (slot) => {
      slots.push(`${period.id}/${slot}`);
      return undefined;
    });
  }
  return allocateArt(pool, slots);
}

export function supplyFor(periodId: string, given: ReadonlyMap<string, Artwork>): ArtSupply {
  return (slot) => given.get(`${periodId}/${slot}`);
}
