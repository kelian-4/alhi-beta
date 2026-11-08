import type { Language } from '../i18n/language';

export const PEOPLE_PER_PAGE = 6;
export const DIRECTION_ID = 'direction';
export const SEARCH_MIN = 2;
export const SEARCH_MAX = 8;

export interface BookSection {
  id: string;
  name: Record<Language, string>;
}

export interface BookWork {
  id: string;
  texts: Record<Language, { title: string; author?: string; description?: string }>;
  section: string;
  image?: string;
  role?: string;
}

export interface BookSource {
  id: string;
  sections: readonly BookSection[];
  artworks: readonly BookWork[];
  preface: Record<Language, readonly string[]>;
  counts: { students: number; filieres: number };
}

export interface BookPerson {
  key: string;
  name: string;
  sub: string;
  text: string;
  photoUrl: string | null;
}

export type BookPage =
  | { type: 'cover'; folio: number }
  | { type: 'back'; folio: number }
  | { type: 'blank'; folio: number }
  | { type: 'title'; folio: number; students: number; filieres: number }
  | { type: 'toc'; folio: number; entries: TocEntry[] }
  | { type: 'preface'; folio: number; paragraphs: readonly string[] }
  | { type: 'group'; folio: number; section: string; photoUrl: string | null; count: number }
  | { type: 'people'; folio: number; section: string; people: BookPerson[] };

type WithoutFolio<T> = T extends unknown ? Omit<T, 'folio'> : never;

export interface TocEntry {
  kind: 'preface' | 'section';
  label: string;
  page: number;
}

export interface SearchEntry {
  key: string;
  name: string;
  section: string;
  page: number;
  haystack: string;
}

export interface BookModel {
  period: string;
  pages: BookPage[];
  search: SearchEntry[];
}

export function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function searchPeople(entries: readonly SearchEntry[], query: string): SearchEntry[] {
  const q = normalize(query.trim());
  if (q.length < SEARCH_MIN) return [];
  return entries.filter((entry) => entry.haystack.includes(q)).slice(0, SEARCH_MAX);
}

export type NameSize = 'normal' | 'medium' | 'long' | 'xlong';

export function nameSize(name: string): NameSize {
  const length = Array.from(name).length;
  if (length > 32) return 'xlong';
  if (length > 24) return 'long';
  if (length > 16) return 'medium';
  return 'normal';
}

export function chunkPeople<T>(list: readonly T[], size = PEOPLE_PER_PAGE): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export function buildBookModel(source: BookSource, lang: Language, prefaceTitle: string): BookModel {
  const pages: BookPage[] = [];
  const push = (page: WithoutFolio<BookPage>): void => {
    pages.push({ ...page, folio: pages.length } as BookPage);
  };
  const startsOnLeftPage = (): boolean => pages.length % 2 === 1;
  const toc: TocEntry[] = [];
  const search: SearchEntry[] = [];

  push({ type: 'cover' });
  push({ type: 'title', students: source.counts.students, filieres: source.counts.filieres });
  push({ type: 'toc', entries: toc });
  toc.push({ kind: 'preface', label: prefaceTitle, page: pages.length });
  push({ type: 'preface', paragraphs: source.preface[lang] });

  const personOf = (work: BookWork, withPhoto: boolean, sectionName: string): BookPerson => {
    const texts = work.texts[lang];
    const person: BookPerson = {
      key: work.id,
      name: texts.title,
      sub: withPhoto ? '' : (texts.author ?? ''),
      text: texts.description ?? '',
      photoUrl: withPhoto ? (work.image ?? null) : null,
    };
    search.push({ key: person.key, name: person.name, section: sectionName, page: -1, haystack: normalize(`${person.name} ${sectionName}`) });
    return person;
  };

  const pushPeople = (sectionName: string, works: readonly BookWork[], withPhoto: boolean): void => {
    for (const group of chunkPeople(works)) {
      const first = search.length;
      const people = group.map((work) => personOf(work, withPhoto, sectionName));
      for (let index = first; index < search.length; index++) search[index].page = pages.length;
      push({ type: 'people', section: sectionName, people });
    }
  };

  const ordered = [...source.sections].sort((a, b) => Number(b.id === DIRECTION_ID) - Number(a.id === DIRECTION_ID));
  for (const section of ordered) {
    const own = source.artworks.filter((work) => work.section === section.id);
    const name = section.name[lang];
    if (section.id === DIRECTION_ID) {
      if (own.length === 0) continue;
      if (!startsOnLeftPage()) push({ type: 'blank' });
      toc.push({ kind: 'section', label: name, page: pages.length });
      pushPeople(name, own, false);
      continue;
    }
    const group = own.find((work) => work.role === 'group');
    const students = own.filter((work) => work.role !== 'group');
    if (students.length === 0) continue;
    if (!startsOnLeftPage()) push({ type: 'blank' });
    toc.push({ kind: 'section', label: name, page: pages.length });
    push({ type: 'group', section: name, photoUrl: group?.image ?? null, count: students.length });
    pushPeople(name, students, true);
  }

  if (pages.length % 2 === 0) push({ type: 'blank' });
  push({ type: 'back' });
  return { period: source.id, pages, search };
}
