import { textsOf, type Artwork } from '../artworks/artworksData';
import { sectionName, type Section } from '../data/sections';
import { t } from '../i18n/strings';
import { chunkEvenly } from './chunk';
import type { HallDef } from './hallPlan';

export interface RoomPlan {
  section: Section;
  part?: number;
  artworks: Artwork[];
  hall?: HallDef;
  returnDoor?: boolean;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

export function artistOf(artwork: Artwork): string {
  return textsOf(artwork).author?.trim() || t().artwork.unknownArtist;
}

export function roomTitle({ section, part }: Pick<RoomPlan, 'section' | 'part'>): string {
  const name = sectionName(section);
  return part === undefined ? name : `${name} ${ROMAN[part] ?? part + 1}`;
}

export function planRooms(artworks: readonly Artwork[], sections: readonly Section[], perRoom: number): RoomPlan[] {
  const rooms: RoomPlan[] = [];
  for (const section of sections) {
    const chunks = chunkEvenly(artworks.filter((artwork) => artwork.section === section.id), perRoom);
    chunks.forEach((chunk, index) => rooms.push({ section, part: chunks.length > 1 ? index : undefined, artworks: chunk }));
  }
  return rooms;
}
