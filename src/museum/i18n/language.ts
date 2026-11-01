export const LANGUAGES = ['fr', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

const STORAGE_KEY = 'ali.language';
const URL_PARAM = 'lang';

const LOCALES: Record<Language, string> = { fr: 'fr-FR', en: 'en-US' };

let current: Language = initialLanguage();
const listeners = new Set<(language: Language) => void>();
document.documentElement.lang = current;

export function language(): Language {
  return current;
}

export function locale(): string {
  return LOCALES[current];
}

export function setLanguage(language: Language): void {
  if (language === current) return;
  current = language;
  document.documentElement.lang = language;
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
  }
  const url = new URL(location.href);
  if (url.searchParams.has(URL_PARAM)) {
    url.searchParams.set(URL_PARAM, language);
    history.replaceState(history.state, '', url);
  }
  for (const listener of listeners) listener(language);
}

export function onLanguageChange(listener: (language: Language) => void): void {
  listeners.add(listener);
}

function initialLanguage(): Language {
  const fromUrl = new URL(location.href).searchParams.get(URL_PARAM);
  if (isLanguage(fromUrl)) return fromUrl;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isLanguage(stored)) return stored;
  } catch {
  }
  const preferred = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of preferred) {
    const code = tag?.slice(0, 2).toLowerCase();
    if (isLanguage(code)) return code;
  }
  return 'fr';
}

function isLanguage(value: unknown): value is Language {
  return LANGUAGES.includes(value as Language);
}
