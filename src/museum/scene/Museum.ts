import * as THREE from 'three';
import { createFrameMonitor, currentTier, lowerTier, type Tier } from '../../lib/quality.mjs';
import { settings } from '../data/settings';

type Updater = (delta: number) => void;

export class Museum {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  tier: Tier = currentTier();

  private readonly container: HTMLElement;
  private readonly updaters = new Set<Updater>();
  private lastTime: number | null = null;
  private readonly monitor = createFrameMonitor();

  constructor(container: HTMLElement) {
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({ antialias: this.tier.antialias, powerPreference: this.tier.name === 'basse' ? 'default' : 'high-performance' });
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(settings.renderer.background);

    const { fov, near, far, eyeHeight } = settings.camera;
    this.camera = new THREE.PerspectiveCamera(fov, 1, near, far);
    this.camera.position.set(0, eyeHeight, 0);

    this.resize();
    window.addEventListener('resize', this.resize);
  }

  onUpdate(fn: Updater): () => void {
    this.updaters.add(fn);
    return () => this.updaters.delete(fn);
  }

  start(): void {
    this.renderer.setAnimationLoop(this.tick);
  }

  stop(): void {
    this.renderer.setAnimationLoop(null);
    this.lastTime = null;
  }

  private readonly tick = (time: number): void => {
    const elapsed = this.lastTime === null ? 0 : time - this.lastTime;
    const delta = Math.min(elapsed / 1000, 0.1);
    this.lastTime = time;
    if (elapsed > 0 && this.monitor.push(elapsed)) this.degrade();

    for (const fn of this.updaters) fn(delta);
    this.renderer.render(this.scene, this.camera);
  };

  private pixelRatio(): number {
    return Math.min(window.devicePixelRatio, settings.renderer.maxPixelRatio, this.tier.pixelRatio);
  }

  private degrade(): void {
    if (this.tier.name === 'basse') return;
    this.tier = lowerTier(this.tier);
    this.renderer.setPixelRatio(this.pixelRatio());
    this.resize();
  }

  private readonly resize = (): void => {
    const { clientWidth: width, clientHeight: height } = this.container;
    this.renderer.setSize(width, height);

    const aspect = width / height;
    const { fov, minHorizontalFov } = settings.camera;
    const halfHorizontal = THREE.MathUtils.degToRad(minHorizontalFov) / 2;
    const fovForMinHorizontal = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(halfHorizontal) / aspect));
    this.camera.aspect = aspect;
    this.camera.fov = Math.max(fov, fovForMinHorizontal);
    this.camera.updateProjectionMatrix();
  };
}
