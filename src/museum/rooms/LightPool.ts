import * as THREE from 'three';
import { spotOf } from '../artworks/createArtwork';

const SPOT_COLOR = 0xfff1e0;
const SPOT_PENUMBRA = 0.45;

export class LightPool {
  private readonly lights: THREE.SpotLight[] = [];
  private readonly intensities: number[] = [];
  private readonly fadeDuration: number;
  private level = 1;

  private readonly capped: boolean;

  constructor(scene: THREE.Scene, size: number, fadeDuration: number, capped = false) {
    this.fadeDuration = fadeDuration;
    this.capped = capped;
    for (let index = 0; index < size; index++) {
      const light = new THREE.SpotLight(SPOT_COLOR, 0, 0, Math.PI / 6, SPOT_PENUMBRA, 2);
      scene.add(light, light.target);
      this.lights.push(light);
      this.intensities.push(0);
    }
  }

  assign(groups: readonly THREE.Object3D[]): void {
    if (groups.length > this.lights.length && !this.capped) console.warn(`Sala con ${groups.length} quadri ma solo ${this.lights.length} faretti`);
    this.lights.forEach((light, index) => {
      const group = groups[index];
      light.intensity = 0;
      this.intensities[index] = 0;
      if (!group) return;
      const spot = spotOf(group);
      group.updateWorldMatrix(true, false);
      light.position.copy(group.localToWorld(spot.position.clone()));
      light.target.position.copy(group.localToWorld(spot.target.clone()));
      light.target.updateMatrixWorld();
      light.angle = spot.angle;
      this.intensities[index] = spot.intensity;
    });
    this.level = 0;
  }

  update(delta: number): void {
    if (this.level >= 1) return;
    this.level = Math.min(1, this.level + delta / this.fadeDuration);
    const brightness = THREE.MathUtils.smoothstep(this.level, 0, 1);
    this.lights.forEach((light, index) => {
      light.intensity = this.intensities[index] * brightness;
    });
  }
}
