import type { Artwork } from '../artworks/artworksData';
import type { Section } from '../data/sections';
import { hashString } from '../utils/random.ts';
import { chunkEvenly } from './chunk.ts';
import type { RoomPlan } from './plan';

export type ArtSupply = (slot: string) => Artwork | undefined;

export function isFiliere(section: Section): boolean {
  return section.id.startsWith('filiere:');
}

export function planRooms(
  artworks: readonly Artwork[],
  sections: readonly Section[],
  perRoom: number,
  art: ArtSupply,
  scope = '',
): RoomPlan[] {
  const rooms: RoomPlan[] = [];
  for (const section of sections) {
    const own = artworks.filter((artwork) => artwork.section === section.id);
    const group = own.find((artwork) => artwork.role === 'group');
    const people = own.filter((artwork) => artwork.role !== 'group');
    const piece = (tag: string): Artwork[] => {
      const source = art(`${section.id}#${tag}`);
      return source ? [{ ...source, id: `${source.id}@${section.id}#${tag}`, section: section.id, role: 'decor' }] : [];
    };

    if (group && isFiliere(section)) {
      rooms.push({ section, kind: 'intro', seed: hashString(`${scope}|${section.id}:intro`), artworks: [group, ...piece('intro')] });
    } else if (group) {
      people.unshift(group);
    }

    const chunks = chunkEvenly(people, perRoom);
    chunks.forEach((chunk, index) => {
      const part = chunks.length > 1 ? index : undefined;
      rooms.push({
        section,
        part,
        seed: hashString(`${scope}|${section.id}:${index}`),
        artworks: [...chunk, ...piece(String(index))],
      });
    });
  }
  return rooms;
}
