import * as THREE from 'three';
import type { Artwork } from '../artworks/artworksData';
import { CANVAS_OFFSET } from '../artworks/createArtwork';
import { artworkOf } from '../artworks/pickArtwork';
import { isNearArtwork } from '../artworks/proximity';
import type { PlayerControls } from '../controls/PlayerControls';
import { t } from '../i18n/strings';
import { setBarriersVisible } from '../scene/Barriers';
import { tweenCamera } from '../scene/cameraTween';
import type { Museum } from '../scene/Museum';
import type { Toast } from '../ui/Toast';
import { ViewerPanel } from '../ui/ViewerPanel';

export interface ViewerOptions {
  maxZoom: number;
  approachDuration: number;
}

interface ArtworkViewerParts {
  museum: Museum;
  controls: PlayerControls;
  toast: Toast;
  parent: HTMLElement;
  reach: number;
  options: ViewerOptions;
}

interface View {
  x: number;
  y: number;
  zoom: number;
}

interface Framing {
  fitHeight: number;
  maxZoom: number;
  screenWidth: number;
  screenHeight: number;
  centerX: number;
  centerY: number;
}

interface ActiveView {
  group: THREE.Object3D;
  artwork: Artwork;
  returnPosition: THREE.Vector3;
  returnQuaternion: THREE.Quaternion;
}

const MIN_DISTANCE = 0.12;
const FIT_MARGIN = 1.03;
const SMOOTHING = 18;
const WHEEL_SPEED = 0.0015;
const STEP_ZOOM = 1.5;
const DOUBLE_ZOOM = 2.5;
const KEY_PAN = 0.15;
const TAP_MAX_DISTANCE = 10;
const TAP_MAX_DURATION = 300;
const DOUBLE_TAP_TIME = 300;
const DOUBLE_TAP_DISTANCE = 30;

export class ArtworkViewer {
  private readonly museum: Museum;
  private readonly controls: PlayerControls;
  private readonly toast: Toast;
  private readonly reach: number;
  private readonly options: ViewerOptions;
  private readonly panel: ViewerPanel;
  private readonly canvas: HTMLCanvasElement;
  private active: ActiveView | null = null;
  private ready = false;
  private showInfo = true;
  private readonly goal: View = { x: 0, y: 0, zoom: 1 };
  private cameraTween: gsap.core.Tween | null = null;
  private readonly pointers = new Map<number, { x: number; y: number; startX: number; startY: number; startTime: number }>();
  private lastTap: { time: number; x: number; y: number } | null = null;
  private lastPointerType = '';

  constructor({ museum, controls, toast, parent, reach, options }: ArtworkViewerParts) {
    this.museum = museum;
    this.controls = controls;
    this.toast = toast;
    this.reach = reach;
    this.options = options;
    this.canvas = museum.renderer.domElement;
    this.panel = new ViewerPanel(parent, {
      zoomIn: () => this.zoomAround(STEP_ZOOM),
      zoomOut: () => this.zoomAround(1 / STEP_ZOOM),
      toggleInfo: () => this.toggleInfo(),
      close: () => this.exit(),
    });

    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerUp);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.canvas.addEventListener('dblclick', this.onDoubleClick);
    document.addEventListener('keydown', this.onKeyDown);
  }

  get isActive(): boolean {
    return this.active !== null;
  }

  get group(): THREE.Object3D | null {
    return this.active?.group ?? null;
  }

  get infoVisible(): boolean {
    return this.showInfo;
  }

  requestStart(group: THREE.Object3D): boolean {
    if (!isNearArtwork(group, this.museum.camera.position, this.reach)) {
      this.toast.show(t().viewer.tooFar);
      return false;
    }
    this.start(group);
    return true;
  }

  start(group: THREE.Object3D): void {
    if (this.active) return;
    this.controls.enabled = false;
    this.controls.unlock();

    const camera = this.museum.camera;
    this.active = { group, artwork: artworkOf(group), returnPosition: camera.position.clone(), returnQuaternion: camera.quaternion.clone() };
    Object.assign(this.goal, { x: 0, y: 0, zoom: 1 });
    this.ready = false;
    this.showInfo = true;
    this.panel.show(this.controls.isTouchMode);
    this.panel.setInfoVisible(true);
    this.canvas.style.cursor = 'grab';
    setBarriersVisible(false);

    const { position, quaternion } = this.poseFor(this.goal, this.framing());
    this.cameraTween?.kill();
    this.cameraTween = tweenCamera(camera, position, quaternion, this.options.approachDuration, () => {
      this.ready = true;
    });
  }

  exit(byEscape = false): void {
    const viewing = this.active;
    if (!viewing) return;
    this.active = null;
    this.ready = false;
    this.pointers.clear();
    this.panel.hide();
    this.canvas.style.cursor = '';
    this.controls.resume(byEscape);

    this.cameraTween?.kill();
    this.cameraTween = tweenCamera(this.museum.camera, viewing.returnPosition, viewing.returnQuaternion, this.options.approachDuration, () => {
      this.controls.enabled = true;
      setBarriersVisible(true);
    });
  }

  update(delta: number): void {
    if (!this.active || !this.ready) return;
    const framing = this.framing();
    this.clamp(framing);
    const { position, quaternion } = this.poseFor(this.goal, framing);
    const t = 1 - Math.exp(-SMOOTHING * delta);
    this.museum.camera.position.lerp(position, t);
    this.museum.camera.quaternion.slerp(quaternion, t);
  }

  private framing(): Framing {
    const { artwork } = this.active!;
    const screen = this.canvas.getBoundingClientRect();
    const fitHeight = Math.max(artwork.height / screen.height, artwork.width / screen.width) * screen.height * FIT_MARGIN;
    const halfFov = THREE.MathUtils.degToRad(this.museum.camera.fov) / 2;
    const maxZoom = Math.max(1, Math.min(this.options.maxZoom, fitHeight / (2 * MIN_DISTANCE * Math.tan(halfFov))));
    return {
      fitHeight,
      maxZoom,
      screenWidth: screen.width,
      screenHeight: screen.height,
      centerX: screen.left + screen.width / 2,
      centerY: screen.top + screen.height / 2,
    };
  }

  private metersPerPixel(framing: Framing, zoom: number): number {
    return framing.fitHeight / zoom / framing.screenHeight;
  }

  private poseFor(view: View, framing: Framing): { position: THREE.Vector3; quaternion: THREE.Quaternion } {
    const { group } = this.active!;
    const halfFov = THREE.MathUtils.degToRad(this.museum.camera.fov) / 2;
    const visibleHeight = framing.fitHeight / view.zoom;
    const distance = Math.max(visibleHeight / 2 / Math.tan(halfFov), MIN_DISTANCE);
    const local = new THREE.Vector3(view.x, view.y, CANVAS_OFFSET + distance);
    return { position: group.localToWorld(local), quaternion: group.getWorldQuaternion(new THREE.Quaternion()) };
  }

  private clamp(framing: Framing): void {
    const { artwork } = this.active!;
    const goal = this.goal;
    goal.zoom = THREE.MathUtils.clamp(goal.zoom, 1, framing.maxZoom);
    const scale = this.metersPerPixel(framing, goal.zoom);
    const limitX = Math.max(0, (artwork.width - framing.screenWidth * scale) / 2);
    const limitY = Math.max(0, (artwork.height - framing.screenHeight * scale) / 2);
    goal.x = THREE.MathUtils.clamp(goal.x, -limitX, limitX);
    goal.y = THREE.MathUtils.clamp(goal.y, -limitY, limitY);
  }

  private zoomAt(clientX: number, clientY: number, factor: number): void {
    if (!this.active) return;
    const framing = this.framing();
    const goal = this.goal;
    const dx = clientX - framing.centerX;
    const dy = clientY - framing.centerY;
    const before = this.metersPerPixel(framing, goal.zoom);
    const pointX = goal.x + dx * before;
    const pointY = goal.y - dy * before;
    goal.zoom = THREE.MathUtils.clamp(goal.zoom * factor, 1, framing.maxZoom);
    const after = this.metersPerPixel(framing, goal.zoom);
    goal.x = pointX - dx * after;
    goal.y = pointY + dy * after;
    this.clamp(framing);
  }

  private zoomAround(factor: number): void {
    if (!this.active || !this.ready) return;
    const framing = this.framing();
    this.zoomAt(framing.centerX, framing.centerY, factor);
  }

  private pan(dx: number, dy: number): void {
    if (!this.active) return;
    const framing = this.framing();
    const scale = this.metersPerPixel(framing, this.goal.zoom);
    this.goal.x -= dx * scale;
    this.goal.y += dy * scale;
    this.clamp(framing);
  }

  private toggleZoom(clientX: number, clientY: number): void {
    if (this.goal.zoom > 1.01) Object.assign(this.goal, { x: 0, y: 0, zoom: 1 });
    else this.zoomAt(clientX, clientY, DOUBLE_ZOOM);
  }

  private toggleInfo(): void {
    if (!this.active) return;
    this.showInfo = !this.showInfo;
    this.panel.setInfoVisible(this.showInfo);
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.lastPointerType = event.pointerType;
    if (!this.active || !this.ready || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const { pointerId, clientX: x, clientY: y } = event;
    this.pointers.set(pointerId, { x, y, startX: x, startY: y, startTime: performance.now() });
    this.canvas.setPointerCapture(pointerId);
    if (event.pointerType === 'mouse') this.canvas.style.cursor = 'grabbing';
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    const pointer = this.pointers.get(event.pointerId);
    if (!pointer || !this.active) return;
    if (this.pointers.size === 1) {
      this.pan(event.clientX - pointer.x, event.clientY - pointer.y);
    } else if (this.pointers.size === 2) {
      const other = [...this.pointers.values()].find((entry) => entry !== pointer)!;
      const before = { x: (pointer.x + other.x) / 2, y: (pointer.y + other.y) / 2 };
      const after = { x: (event.clientX + other.x) / 2, y: (event.clientY + other.y) / 2 };
      const distanceBefore = Math.hypot(pointer.x - other.x, pointer.y - other.y);
      const distanceAfter = Math.hypot(event.clientX - other.x, event.clientY - other.y);
      if (distanceBefore > 0) this.zoomAt(before.x, before.y, distanceAfter / distanceBefore);
      this.pan(after.x - before.x, after.y - before.y);
    }
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    const pointer = this.pointers.get(event.pointerId);
    if (!pointer) return;
    this.pointers.delete(event.pointerId);
    if (event.pointerType === 'mouse') this.canvas.style.cursor = this.active ? 'grab' : '';
    if (event.pointerType === 'mouse' || event.type !== 'pointerup' || this.pointers.size > 0) return;

    const now = performance.now();
    const isTap =
      Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) < TAP_MAX_DISTANCE && now - pointer.startTime < TAP_MAX_DURATION;
    if (!isTap) return;
    const last = this.lastTap;
    if (last && now - last.time < DOUBLE_TAP_TIME && Math.hypot(event.clientX - last.x, event.clientY - last.y) < DOUBLE_TAP_DISTANCE) {
      this.toggleZoom(event.clientX, event.clientY);
      this.lastTap = null;
    } else {
      this.lastTap = { time: now, x: event.clientX, y: event.clientY };
    }
  };

  private readonly onWheel = (event: WheelEvent): void => {
    if (!this.active) return;
    event.preventDefault();
    if (!this.ready) return;
    let pixels = event.deltaY;
    if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) pixels *= 16;
    else if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) pixels *= window.innerHeight;
    this.zoomAt(event.clientX, event.clientY, Math.exp(-pixels * WHEEL_SPEED));
  };

  private readonly onDoubleClick = (event: MouseEvent): void => {
    if (this.active && this.ready && this.lastPointerType === 'mouse') this.toggleZoom(event.clientX, event.clientY);
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (!this.active) return;
    if (event.code === 'Escape') {
      this.exit(true);
      event.preventDefault();
      return;
    }
    if (!this.ready) return;
    const framing = this.framing();
    const stepX = framing.screenWidth * KEY_PAN;
    const stepY = framing.screenHeight * KEY_PAN;
    switch (event.key) {
      case '+':
      case '=':
        this.zoomAround(STEP_ZOOM);
        break;
      case '-':
        this.zoomAround(1 / STEP_ZOOM);
        break;
      case '0':
        Object.assign(this.goal, { x: 0, y: 0, zoom: 1 });
        break;
      case 'i':
      case 'I':
        this.toggleInfo();
        break;
      case 'ArrowLeft':
        this.pan(stepX, 0);
        break;
      case 'ArrowRight':
        this.pan(-stepX, 0);
        break;
      case 'ArrowUp':
        this.pan(0, stepY);
        break;
      case 'ArrowDown':
        this.pan(0, -stepY);
        break;
      default:
        return;
    }
    event.preventDefault();
  };
}
