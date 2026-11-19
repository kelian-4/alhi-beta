import { seededRandom } from '../utils/random.ts';

export interface FloorTone {
  name: string;
  base: string;
  hue: readonly [number, number];
  saturation: readonly [number, number];
  lightness: readonly [number, number];
}

export const FLOOR_TONES: readonly FloorTone[] = [
  { name: 'chene', base: '#3a2c1f', hue: [29, 35], saturation: [30, 38], lightness: [39, 47] },
  { name: 'noyer', base: '#2a1d14', hue: [20, 26], saturation: [34, 42], lightness: [27, 34] },
  { name: 'frene', base: '#6a5a44', hue: [36, 41], saturation: [28, 36], lightness: [56, 63] },
  { name: 'ebene', base: '#1f1611', hue: [14, 19], saturation: [22, 30], lightness: [19, 25] },
  { name: 'erable', base: '#4a3622', hue: [32, 38], saturation: [44, 52], lightness: [48, 55] },
];

export const TRIM_COLORS: readonly number[] = [0xf1ece2, 0xffffff, 0xe6dccb, 0xd8d3c6];

export interface RoomStyle {
  floor: number;
  trim: number;
  wall: string;
}

export const DEFAULT_STYLE: RoomStyle = { floor: 0, trim: 0, wall: '' };

const WALL_HUE_SHIFT = 8;
const WALL_LIGHT_SHIFT = 0.035;

function toHsl(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1), 16);
  const r = ((value >> 16) & 255) / 255;
  const g = ((value >> 8) & 255) / 255;
  const b = (value & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  return [h, s, l];
}

function fromHsl(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const channel = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return `#${[channel(0), channel(8), channel(4)].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

export function tintWall(color: string, seed: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  const random = seededRandom(seed ^ 0x5bd1e995);
  const [h, s, l] = toHsl(color);
  const hue = (h + (random() * 2 - 1) * WALL_HUE_SHIFT + 360) % 360;
  const light = Math.min(0.9, Math.max(0.4, l + (random() * 2 - 1) * WALL_LIGHT_SHIFT));
  return fromHsl(hue, s, light);
}

export function roomStyle(seed: number, wall: string): RoomStyle {
  const random = seededRandom(seed ^ 0x9e3779b1);
  return {
    floor: Math.floor(random() * FLOOR_TONES.length),
    trim: Math.floor(random() * TRIM_COLORS.length),
    wall: tintWall(wall, seed),
  };
}
