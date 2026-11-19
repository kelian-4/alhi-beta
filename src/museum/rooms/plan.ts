import { textsOf, type Artwork } from '../artworks/artworksData';
import { sectionName, type Section } from '../data/sections';
import { t } from '../i18n/strings';
import type { HallDef } from './hallPlan';

export interface RoomPlan {
  section: Section;
  part?: number;
  kind?: 'intro';
  seed?: number;
  artworks: Artwork[];
  lecterns?: Artwork[];
  hall?: HallDef;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

export function artistOf(artwork: Artwork): string {
  return textsOf(artwork).author?.trim() || t().artwork.unknownArtist;
}

export function roomTitle({ section, part, kind }: Pick<RoomPlan, 'section' | 'part' | 'kind'>): string {
  const name = sectionName(section);
  if (kind === 'intro') return t().room.groupPhoto(name);
  return part === undefined ? name : `${name} ${ROMAN[part] ?? part + 1}`;
}
