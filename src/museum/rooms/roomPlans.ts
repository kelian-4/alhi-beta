import type { Artwork } from '../artworks/artworksData';
import type { Section } from '../data/sections';
import { hashString, seededRandom } from '../utils/random.ts';
import { chunkEvenly } from './chunk.ts';
import type { RoomPlan } from './plan';

export function isFiliere(section: Section): boolean {
  return section.id.startsWith('filiere:');
}

export function planRooms(
  artworks: readonly Artwork[],
  sections: readonly Section[],
  perRoom: number,
  art: readonly Artwork[],
): RoomPlan[] {
  const rooms: RoomPlan[] = [];
  for (const section of sections) {
    const own = artworks.filter((artwork) => artwork.section === section.id);
    const group = own.find((artwork) => artwork.role === 'group');
    const people = own.filter((artwork) => artwork.role !== 'group');
    const random = seededRandom(hashString(section.id));
    const piece = (tag: string): Artwork[] => {
      if (art.length === 0) return [];
      const source = art[Math.floor(random() * art.length)];
      return [{ ...source, id: `${source.id}@${section.id}#${tag}`, section: section.id, role: 'decor' }];
    };

    if (group && isFiliere(section)) {
      rooms.push({ section, kind: 'intro', seed: hashString(`${section.id}:intro`), artworks: [group, ...piece('intro')] });
    } else if (group) {
      people.unshift(group);
    }

    const chunks = chunkEvenly(people, perRoom);
    chunks.forEach((chunk, index) => {
      const part = chunks.length > 1 ? index : undefined;
      rooms.push({
        section,
        part,
        seed: hashString(`${section.id}:${index}`),
        artworks: [...chunk, ...piece(String(index))],
      });
    });
  }
  return rooms;
}
