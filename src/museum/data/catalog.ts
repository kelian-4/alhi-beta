import type { Artwork } from '../artworks/artworksData';
import type { Section } from './sections';

export interface MuseumPeriod {
  id: string;
  label: string;
  sections: Section[];
  artworks: Artwork[];
}

export interface MuseumHall {
  paintings: Artwork[];
  lecterns: Artwork[];
  modelsBase: string;
}

export interface MuseumCatalog {
  periods: MuseumPeriod[];
  hall: MuseumHall;
}

export function readCatalog(): MuseumCatalog {
  const element = document.getElementById('museum-data');
  const data = element ? (JSON.parse(element.textContent ?? '{}') as Partial<MuseumCatalog>) : {};
  return {
    periods: Array.isArray(data.periods) ? data.periods : [],
    hall: {
      paintings: Array.isArray(data.hall?.paintings) ? data.hall.paintings : [],
      lecterns: Array.isArray(data.hall?.lecterns) ? data.hall.lecterns : [],
      modelsBase: data.hall?.modelsBase ?? '',
    },
  };
}
