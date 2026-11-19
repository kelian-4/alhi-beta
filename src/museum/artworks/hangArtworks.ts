import * as THREE from 'three';
import type { PlacedArtwork } from '../rooms/layout';
import type { Room } from '../scene/Room';
import type { Artwork } from './artworksData';
import { createArtwork, markShared } from './createArtwork';
import { fetchImage } from './imageCache';
import { createPageTexture } from './pageTexture';
import { createPlaceholderTexture } from './placeholder';

export interface HangOptions {
  maxAnisotropy: number;
  reflections: THREE.Texture;
  spotStrength: number;
}

const FRAME_COLOR = 0xc29a4c;
let frameMaterial: THREE.Material | null = null;

export function sharedFrameMaterial(options: HangOptions): THREE.Material {
  frameMaterial ??= markShared(
    new THREE.MeshStandardMaterial({ color: FRAME_COLOR, metalness: 1, roughness: 0.32, envMap: options.reflections, vertexColors: true }),
  );
  return frameMaterial;
}

export function hangArtworks(placed: readonly PlacedArtwork[], room: Room, options: HangOptions): THREE.Group {
  const frameMaterial = sharedFrameMaterial(options);
  const context = { frameMaterial, maxAnisotropy: options.maxAnisotropy, ceilingHeight: room.height, spotStrength: options.spotStrength };
  const group = new THREE.Group();
  group.name = 'artworks';
  for (const { artwork, wall, position, centerHeight } of placed) {
    group.add(createArtwork(artwork, room.walls[wall], position, centerHeight, context));
  }
  return group;
}

export async function loadArtworkTexture(artwork: Artwork, maxAnisotropy: number): Promise<THREE.Texture> {
  if (artwork.page) return createPageTexture(artwork, maxAnisotropy);
  if (!artwork.image) return createPlaceholderTexture(artwork, maxAnisotropy);
  try {
    const bitmap = await createImageBitmap(await fetchImage(artwork.image), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const texture = new THREE.Texture(bitmap);
    const close = () => bitmap.close();
    texture.onUpdate = close;
    texture.addEventListener('dispose', close);
    texture.flipY = false;
    texture.repeat.y = -1;
    texture.offset.y = 1;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = maxAnisotropy;
    texture.needsUpdate = true;
    return texture;
  } catch {
    console.warn(`Image de "${artwork.id}" non chargée (${artwork.image}) : image de remplacement utilisée`);
    return createPlaceholderTexture(artwork, maxAnisotropy);
  }
}
