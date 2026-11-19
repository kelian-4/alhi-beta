import * as THREE from 'three';
import { hashString } from '../utils/random';
import { initialsOf } from '../utils/initials';
import { createTextureCanvas } from '../utils/textureCanvas';
import type { Artwork } from './artworksData';

const LONG_SIDE = 512;
const SERIF = "Georgia, 'Times New Roman', serif";

const PALETTES = [
  ['#e8dcc4', '#c9b58c'],
  ['#d9e2d3', '#aebfa3'],
  ['#dde3ea', '#a9b7c7'],
  ['#ecd9d4', '#c9a79f'],
  ['#e3dcec', '#b7a9c9'],
];

export function createPlaceholderTexture(artwork: Artwork, maxAnisotropy: number): THREE.CanvasTexture {
  const aspect = artwork.width / artwork.height;
  const width = aspect >= 1 ? LONG_SIDE : Math.round(LONG_SIDE * aspect);
  const height = aspect >= 1 ? Math.round(LONG_SIDE / aspect) : LONG_SIDE;

  const ctx = createTextureCanvas(width, height);
  const palette = PALETTES[hashString(artwork.id) % PALETTES.length];

  const background = ctx.createLinearGradient(0, 0, 0, height);
  background.addColorStop(0, palette[0]);
  background.addColorStop(1, palette[1]);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  const initials = initialsOf(artwork.texts.fr.title);
  ctx.fillStyle = 'rgb(45 36 28 / 0.78)';
  ctx.font = `500 ${Math.round(Math.min(width, height) * 0.42)}px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, width / 2, height / 2, width * 0.8);

  const texture = new THREE.CanvasTexture(ctx.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}
