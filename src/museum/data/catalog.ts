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
  fresco: Artwork | null;
  lecterns: Artwork[];
  modelsBase: string;
  outsideUrl: string;
}

export interface CourseSupport {
  nom: string;
  ext: string;
  url: string;
}

export interface LibraryCourse {
  filiere: string;
  filiereLabel: string;
  intitule: string;
  annee: string;
  period: string;
  volumeHoraire: number | null;
  supports: CourseSupport[];
}

export interface MuseumCatalog {
  periods: MuseumPeriod[];
  art: Artwork[];
  hall: MuseumHall;
  courses: LibraryCourse[];
}

export function readCatalog(): MuseumCatalog {
  const element = document.getElementById('museum-data');
  const data = element ? (JSON.parse(element.textContent ?? '{}') as Partial<MuseumCatalog>) : {};
  return {
    periods: Array.isArray(data.periods) ? data.periods : [],
    art: Array.isArray(data.art) ? data.art : [],
    hall: {
      paintings: Array.isArray(data.hall?.paintings) ? data.hall.paintings : [],
      fresco: data.hall?.fresco ?? null,
      lecterns: Array.isArray(data.hall?.lecterns) ? data.hall.lecterns : [],
      modelsBase: data.hall?.modelsBase ?? '',
      outsideUrl: data.hall?.outsideUrl ?? '',
    },
    courses: Array.isArray(data.courses) ? data.courses : [],
  };
}
