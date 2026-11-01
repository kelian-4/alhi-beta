import type { Artwork } from '../artworks/artworksData';
import type { Section } from './sections';

export interface MuseumPeriod {
  id: string;
  label: string;
  sections: Section[];
  artworks: Artwork[];
}

export interface MuseumCatalog {
  periods: MuseumPeriod[];
}

export function readCatalog(): MuseumCatalog {
  const element = document.getElementById('museum-data');
  const data = element ? (JSON.parse(element.textContent ?? '{}') as Partial<MuseumCatalog>) : {};
  return { periods: Array.isArray(data.periods) ? data.periods : [] };
}

export function pickPeriod(catalog: MuseumCatalog, requested: string | null): MuseumPeriod | undefined {
  return catalog.periods.find((period) => period.id === requested) ?? catalog.periods.at(-1);
}
