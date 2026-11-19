import { language, type Language } from '../i18n/language';

export interface Section {
  id: string;
  name: Record<Language, string>;
  wall: string;
}

export function sectionName(section: Section): string {
  return section.name[language()];
}
