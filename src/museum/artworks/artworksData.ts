import { language, type Language } from '../i18n/language';

export interface ArtworkTexts {
  title: string;
  author?: string;
  location?: string;
  description?: string;
}

export interface Artwork {
  id: string;
  texts: Record<Language, ArtworkTexts>;
  section: string;
  image?: string;
  thumb?: string;
  width: number;
  height: number;
  source?: string;
  role?: 'group';
  page?: { center?: boolean; columns?: number };
}

export function textsOf(artwork: Artwork): ArtworkTexts {
  return artwork.texts[language()];
}
