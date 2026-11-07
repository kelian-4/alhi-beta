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
  center?: boolean;
  columns?: number;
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
  center: boolean;
  columns: number;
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
  const lineX = page.center ? page.width / 2 : page.margin;
  const lines: PageLine[] = [];
  let y = page.margin;

  if (content.author) {
    y += AUTHOR_SIZE;
    lines.push({ text: content.author.toUpperCase(), x: lineX, y, size: AUTHOR_SIZE, kind: 'author' });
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
    lines.push({ text, x: lineX, y, size: titleSize, kind: 'title' });
  }
  y += titleSize * 0.45;
  const ruleY = y;
  y += titleSize * 0.35;

  const limit = page.height - page.margin;
  const maxColumns = Math.max(1, page.columns ?? 1);
  const gutter = 48;
  let result: { lines: PageLine[]; size: number; fits: boolean; columns: number } | null = null;
  for (let columns = 1; columns <= maxColumns && !result?.fits; columns++) {
    const columnWidth = (width - (columns - 1) * gutter) / columns;
    const groups: string[][] = Array.from({ length: columns }, () => []);
    const per = Math.ceil(content.paragraphs.length / columns);
    content.paragraphs.forEach((paragraph, index) => groups[Math.min(columns - 1, Math.floor(index / Math.max(per, 1)))].push(paragraph));
    for (const size of BODY_SIZES) {
      const body: PageLine[] = [];
      let fitsAll = true;
      groups.forEach((group, column) => {
        const left = page.margin + column * (columnWidth + gutter);
        const x = page.center ? left + columnWidth / 2 : left;
        let cursor = y;
        for (const [index, paragraph] of group.entries()) {
          if (index > 0) cursor += size * PARAGRAPH_GAP;
          for (const text of wrapWords(paragraph, columnWidth, size, 'body', measure)) {
            cursor += size * LINE_HEIGHT;
            body.push({ text, x, y: cursor, size, kind: 'body' });
          }
        }
        if (cursor > limit) fitsAll = false;
      });
      result = { lines: body, size, fits: fitsAll, columns };
      if (fitsAll) break;
    }
  }
  const body = result ?? { lines: [], size: BODY_SIZES[BODY_SIZES.length - 1], fits: true, columns: 1 };
  lines.push(...body.lines);
  return { lines, titleSize, bodySize: body.size, fits: body.fits, ruleY, center: Boolean(page.center), columns: body.columns };
}
