import * as THREE from 'three';
import { FLOOR_TONES, type FloorTone } from '../data/roomStyle';
import { seededRandom } from '../utils/random';
import { createTextureCanvas } from '../utils/textureCanvas';

export const PARQUET_TILE_SIZE = 1.44;

const SIZE = 1024;
const COLUMNS = 4;
const PLANKS_PER_COLUMN = 12;
const GAP = 2.5;

export function createParquetTexture(maxAnisotropy: number, tone: FloorTone = FLOOR_TONES[0]): THREE.CanvasTexture {
  const ctx = createTextureCanvas(SIZE, SIZE);
  const random = seededRandom(11);
  const columnWidth = SIZE / COLUMNS;
  const plankStep = SIZE / PLANKS_PER_COLUMN;

  ctx.fillStyle = tone.base;
  ctx.fillRect(0, 0, SIZE, SIZE);

  for (let column = 0; column < COLUMNS; column++) {
    const slope = column % 2 === 0 ? 1 : -1;
    const left = column * columnWidth;
    const start = slope > 0 ? 0 : columnWidth;
    for (let plank = 0; plank < PLANKS_PER_COLUMN; plank++) {
      const seed = Math.floor(random() * 2 ** 31);
      const top = start + plank * plankStep;
      for (const shift of [-SIZE, 0, SIZE]) drawPlank(ctx, seed, left, top + shift, columnWidth, plankStep, slope, tone);
    }
  }

  const texture = new THREE.CanvasTexture(ctx.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

function drawPlank(ctx: CanvasRenderingContext2D, seed: number, left: number, top: number, width: number, step: number, slope: number, tone: FloorTone): void {
  const random = seededRandom(seed);
  const hue = tone.hue[0] + random() * (tone.hue[1] - tone.hue[0]);
  const saturation = tone.saturation[0] + random() * (tone.saturation[1] - tone.saturation[0]);
  const lightness = tone.lightness[0] + random() * (tone.lightness[1] - tone.lightness[0]);

  const inset = (GAP / 2) * Math.SQRT2;
  const x0 = left + GAP / 2;
  const x1 = left + width - GAP / 2;
  const edge = (x: number, offset: number) => top + offset + slope * (x - left);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0, edge(x0, inset));
  ctx.lineTo(x1, edge(x1, inset));
  ctx.lineTo(x1, edge(x1, step - inset));
  ctx.lineTo(x0, edge(x0, step - inset));
  ctx.closePath();
  ctx.clip();

  const gradient = ctx.createLinearGradient(x0, edge(x0, 0), x1, edge(x1, 0));
  gradient.addColorStop(0, `hsl(${hue} ${saturation}% ${lightness + 3}%)`);
  gradient.addColorStop(1, `hsl(${hue} ${saturation}% ${lightness - 3}%)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(left, Math.min(edge(left, 0), edge(left + width, 0)) - 1, width, width + step + 2);

  const veins = 6 + Math.floor(random() * 7);
  for (let i = 0; i < veins; i++) {
    const offset = random() * step;
    const amplitude = 0.5 + random() * 2;
    const frequency = 0.02 + random() * 0.05;
    const phase = random() * Math.PI * 2;
    ctx.beginPath();
    for (let x = left; x <= left + width; x += 6) {
      const y = edge(x, offset) + Math.sin(x * frequency + phase) * amplitude;
      if (x === left) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = `hsl(${hue} ${saturation + 6}% ${lightness - 12 - random() * 8}% / ${0.15 + random() * 0.3})`;
    ctx.lineWidth = 0.6 + random() * 1.4;
    ctx.stroke();
  }

  ctx.restore();
}
