import * as THREE from 'three';
import { createTextureCanvas } from '../utils/textureCanvas';
import { textsOf, type Artwork } from './artworksData';
import { layoutPage, type PageKind } from './pageLayout';

const PAGE_WIDTH = 1400;
const MARGIN = 80;
const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "system-ui, -apple-system, 'Segoe UI', sans-serif";

const COLORS: Record<PageKind, string> = {
  author: '#9a3b32',
  title: '#2b2118',
  body: '#3a3128',
};

function fontOf(kind: PageKind, size: number): string {
  if (kind === 'author') return `600 ${size}px ${SANS}`;
  return `${kind === 'title' ? 500 : 400} ${size}px ${SERIF}`;
}

export function createPageTexture(artwork: Artwork, maxAnisotropy: number): THREE.CanvasTexture {
  const texts = textsOf(artwork);
  const height = Math.round((PAGE_WIDTH * artwork.height) / artwork.width);
  const ctx = createTextureCanvas(PAGE_WIDTH, height);

  ctx.fillStyle = '#f7f1e3';
  ctx.fillRect(0, 0, PAGE_WIDTH, height);
  ctx.strokeStyle = '#d8ccb2';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, PAGE_WIDTH - 48, height - 48);

  const paragraphs = (texts.description ?? '')
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const measure = (text: string, size: number, kind: PageKind) => {
    ctx.font = fontOf(kind, size);
    return ctx.measureText(text).width;
  };
  const page = layoutPage({ author: texts.author, title: texts.title, paragraphs }, { width: PAGE_WIDTH, height, margin: MARGIN, center: artwork.page?.center, columns: artwork.page?.columns }, measure);

  if (!page.fits) console.warn(`Le texte de "${artwork.id}" ne tient pas sur la page : certaines lignes sont hors du cadre`);

  ctx.strokeStyle = '#c29a4c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  const ruleStart = page.center ? PAGE_WIDTH / 2 - 110 : MARGIN;
  ctx.moveTo(ruleStart, page.ruleY);
  ctx.lineTo(ruleStart + 220, page.ruleY);
  ctx.stroke();

  ctx.textAlign = page.center ? 'center' : 'left';
  ctx.textBaseline = 'alphabetic';
  for (const line of page.lines) {
    ctx.font = fontOf(line.kind, line.size);
    ctx.fillStyle = COLORS[line.kind];
    ctx.fillText(line.text, line.x, line.y);
  }

  const texture = new THREE.CanvasTexture(ctx.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}
