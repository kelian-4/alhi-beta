import type { Artwork } from '../artworks/artworksData';
import type { Language } from '../i18n/language';
import type { Section } from './sections';

export interface MuseumPeriod {
  id: string;
  label: string;
  sections: Section[];
  artworks: Artwork[];
  book: Artwork;
  preface: Record<Language, string[]>;
  counts: { students: number; filieres: number };
}

export interface MuseumHall {
  paintings: Artwork[];
  mural: Artwork | null;
  fresco: Artwork | null;
  lecterns: Artwork[];
  modelsBase: string;
  outsideUrl: string;
}

export interface MuseumCatalog {
  periods: MuseumPeriod[];
  art: Artwork[];
  hall: MuseumHall;
}

export function readCatalog(): MuseumCatalog {
  const element = document.getElementById('museum-data');
  const data = element ? (JSON.parse(element.textContent ?? '{}') as Partial<MuseumCatalog>) : {};
  return {
    periods: Array.isArray(data.periods) ? data.periods : [],
    art: Array.isArray(data.art) ? data.art : [],
    hall: {
      paintings: Array.isArray(data.hall?.paintings) ? data.hall.paintings : [],
      mural: data.hall?.mural ?? null,
      fresco: data.hall?.fresco ?? null,
      lecterns: Array.isArray(data.hall?.lecterns) ? data.hall.lecterns : [],
      modelsBase: data.hall?.modelsBase ?? '',
      outsideUrl: data.hall?.outsideUrl ?? '',
    },
  };
}
