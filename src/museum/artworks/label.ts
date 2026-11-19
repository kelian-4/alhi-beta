import * as THREE from 'three';
import { createTextureCanvas } from '../utils/textureCanvas';
import { textsOf, type Artwork } from './artworksData';

export const LABEL_WIDTH = 0.4;
export const LABEL_GAP = 0.12;
export const LABEL_CENTER_HEIGHT = 1.4;
const LABEL_DEPTH = 0.008;

const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 400;
export const LABEL_HEIGHT = (LABEL_WIDTH * CANVAS_HEIGHT) / CANVAS_WIDTH;
const PADDING = 40;
const BACKGROUND = '#2b2724';
const TEXT_COLOR = '#f4efe6';
const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

const edgeMaterial = new THREE.MeshStandardMaterial({ color: BACKGROUND, roughness: 0.9 });
edgeMaterial.userData.shared = true;

export function createLabel(artwork: Artwork, maxAnisotropy: number): THREE.Mesh {
  const texture = new THREE.CanvasTexture(drawLabel(artwork));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;

  const front = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9 });
  const label = new THREE.Mesh(new THREE.BoxGeometry(LABEL_WIDTH, LABEL_HEIGHT, LABEL_DEPTH).translate(0, 0, LABEL_DEPTH / 2), [
    edgeMaterial,
    edgeMaterial,
    edgeMaterial,
    edgeMaterial,
    front,
    edgeMaterial,
  ]);
  label.name = 'label';
  return label;
}

export function redrawLabel(label: THREE.Mesh, artwork: Artwork): void {
  const texture = (label.material as THREE.MeshStandardMaterial[])[4].map!;
  texture.image = drawLabel(artwork);
  texture.needsUpdate = true;
}

function drawLabel(artwork: Artwork): HTMLCanvasElement {
  const ctx = createTextureCanvas(CANVAS_WIDTH, CANVAS_HEIGHT);

  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  const maxWidth = CANVAS_WIDTH - 2 * PADDING;
  const { title, author } = textsOf(artwork);

  let titleSize = 64;
  let titleLines = wrap(ctx, title, `italic ${titleSize}px ${SERIF}`, maxWidth);
  while (titleLines.length > 2 && titleSize > 44) {
    titleSize -= 2;
    titleLines = wrap(ctx, title, `italic ${titleSize}px ${SERIF}`, maxWidth);
  }

  type Segment = { text: string; color: string };
  const lines: { segments: Segment[]; font: string; height: number; spaceBefore: number }[] = [];
  if (author) lines.push({ segments: [{ text: author.toUpperCase(), color: TEXT_COLOR }], font: `600 50px ${SANS}`, height: 58, spaceBefore: 0 });
  titleLines.forEach((text, index) =>
    lines.push({
      segments: [{ text, color: TEXT_COLOR }],
      font: `italic ${titleSize}px ${SERIF}`,
      height: titleSize * 1.15,
      spaceBefore: index === 0 && author ? 14 : 0,
    }),
  );

  const blockHeight = lines.reduce((sum, line) => sum + line.spaceBefore + line.height, 0);
  let y = (CANVAS_HEIGHT - blockHeight) / 2;
  ctx.textBaseline = 'top';
  for (const line of lines) {
    y += line.spaceBefore;
    ctx.font = line.font;
    let x = PADDING;
    for (const segment of line.segments) {
      ctx.fillStyle = segment.color;
      ctx.fillText(segment.text, x, y, maxWidth - (x - PADDING));
      x += ctx.measureText(segment.text).width;
    }
    y += line.height;
  }
  return ctx.canvas;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, font: string, maxWidth: number): string[] {
  ctx.font = font;
  const lines: string[] = [];
  let current = '';
  for (const word of text.split(/\s+/)) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && ctx.measureText(candidate).width > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}
