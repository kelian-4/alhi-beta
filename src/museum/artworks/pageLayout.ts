export type PageKind = 'author' | 'title' | 'body';

export interface PageLine {
  text: string;
  x: number;
  y: number;
  size: number;
  kind: PageKind;
}

export interface PageSpec {
  width: number;
  height: number;
  margin: number;
}

export interface PageContent {
  author?: string;
  title: string;
  paragraphs: readonly string[];
}

export interface PageResult {
  lines: PageLine[];
  titleSize: number;
  bodySize: number;
  fits: boolean;
  ruleY: number;
}

export type Measure = (text: string, size: number, kind: PageKind) => number;

const AUTHOR_SIZE = 30;
const TITLE_SIZES = [66, 58, 50, 44, 38];
const BODY_SIZES = [38, 36, 34, 32, 30, 28, 26, 24, 22];
const LINE_HEIGHT = 1.38;
const PARAGRAPH_GAP = 0.55;
const MAX_TITLE_LINES = 3;

export function wrapWords(text: string, maxWidth: number, size: number, kind: PageKind, measure: Measure): string[] {
  const lines: string[] = [];
  let current = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && measure(candidate, size, kind) > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function layoutPage(content: PageContent, page: PageSpec, measure: Measure): PageResult {
  const width = page.width - 2 * page.margin;
  const lines: PageLine[] = [];
  let y = page.margin;

  if (content.author) {
    y += AUTHOR_SIZE;
    lines.push({ text: content.author.toUpperCase(), x: page.margin, y, size: AUTHOR_SIZE, kind: 'author' });
    y += AUTHOR_SIZE * 0.7;
  }

  let titleSize = TITLE_SIZES[TITLE_SIZES.length - 1];
  let titleLines = wrapWords(content.title, width, titleSize, 'title', measure);
  for (const size of TITLE_SIZES) {
    const wrapped = wrapWords(content.title, width, size, 'title', measure);
    if (wrapped.length <= MAX_TITLE_LINES) {
      titleSize = size;
      titleLines = wrapped;
      break;
    }
  }
  for (const text of titleLines) {
    y += titleSize * 1.15;
    lines.push({ text, x: page.margin, y, size: titleSize, kind: 'title' });
  }
  y += titleSize * 0.45;
  const ruleY = y;
  y += titleSize * 0.35;

  const limit = page.height - page.margin;
  let best: PageLine[] = [];
  let bestSize = BODY_SIZES[BODY_SIZES.length - 1];
  let fits = false;
  for (const size of BODY_SIZES) {
    const body: PageLine[] = [];
    let cursor = y;
    for (const [index, paragraph] of content.paragraphs.entries()) {
      if (index > 0) cursor += size * PARAGRAPH_GAP;
      for (const text of wrapWords(paragraph, width, size, 'body', measure)) {
        cursor += size * LINE_HEIGHT;
        body.push({ text, x: page.margin, y: cursor, size, kind: 'body' });
      }
    }
    best = body;
    bestSize = size;
    if (cursor <= limit) {
      fits = true;
      break;
    }
  }
  lines.push(...best);
  return { lines, titleSize, bodySize: bestSize, fits, ruleY };
}
