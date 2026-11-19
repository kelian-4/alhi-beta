import * as THREE from 'three';
import { pointerFromEvent } from '../artworks/pickArtwork';
import { resolveCollisions } from './collisions';
import { Joystick } from './Joystick';

export interface PlayerOptions {
  radius: number;
  speed: number;
  mouseLookSpeed: number;
  touchLookSpeed: number;
}

const PITCH_MARGIN = 0.05;
const PITCH_LIMIT = Math.PI / 2 - PITCH_MARGIN;
const ACCELERATION = 10;
const TAP_MAX_DISTANCE = 10;
const TAP_MAX_DURATION = 400;
const MOUSE_JUMP_MIN = 50;
const MOUSE_JUMP_RATIO = 3;
const MOUSE_REST = 100;

const FORWARD_KEYS = ['KeyW', 'ArrowUp'];
const BACKWARD_KEYS = ['KeyS', 'ArrowDown'];
const LEFT_KEYS = ['KeyA', 'ArrowLeft'];
const RIGHT_KEYS = ['KeyD', 'ArrowRight'];

const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _target = new THREE.Vector3();
const _step = new THREE.Vector3();
const SCREEN_CENTER = new THREE.Vector2(0, 0);

export class PlayerControls {
  onTap: ((pointer: THREE.Vector2) => boolean) | null = null;

  private isEnabled = true;

  private readonly camera: THREE.Camera;
  private readonly domElement: HTMLElement;
  private readonly colliders: readonly THREE.Box3[];
  private readonly options: PlayerOptions;
  private readonly joystick: Joystick;
  private readonly keys = new Set<string>();
  private readonly velocity = new THREE.Vector3();
  private readonly listeners = new Set<() => void>();
  private touchMode = window.matchMedia('(pointer: coarse)').matches;
  private look: { pointerId: number; x: number; y: number; startX: number; startY: number; startTime: number } | null = null;
  private lastMouseMove = { size: 0, time: 0 };
  private lockOnEscapeUp = false;

  constructor(camera: THREE.Camera, domElement: HTMLElement, colliders: readonly THREE.Box3[], options: PlayerOptions) {
    this.camera = camera;
    this.domElement = domElement;
    this.colliders = colliders;
    this.options = options;

    this.joystick = new Joystick(domElement.parentElement ?? document.body);
    this.joystick.visible = this.touchMode;

    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('mousemove', this.onMouseMove);
    domElement.addEventListener('pointerdown', this.onPointerDown);
    domElement.addEventListener('pointermove', this.onPointerMove);
    domElement.addEventListener('pointerup', this.onPointerUp);
    domElement.addEventListener('pointercancel', this.onPointerUp);
    document.addEventListener('keydown', this.onKeyDown);
    document.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  get isLocked(): boolean {
    return document.pointerLockElement === this.domElement;
  }

  get isTouchMode(): boolean {
    return this.touchMode;
  }

  get enabled(): boolean {
    return this.isEnabled;
  }

  set enabled(enabled: boolean) {
    if (enabled === this.isEnabled) return;
    this.isEnabled = enabled;
    this.joystick.visible = enabled && this.touchMode;
    if (!enabled) {
      this.velocity.set(0, 0, 0);
      this.look = null;
    }
    this.notify();
  }

  lock(): void {
    Promise.resolve(this.domElement.requestPointerLock()).catch(() => {});
  }

  unlock(): void {
    this.lockOnEscapeUp = false;
    if (this.isLocked) document.exitPointerLock();
  }

  resume(byEscape: boolean): void {
    if (this.touchMode) return;
    if (byEscape) this.lockOnEscapeUp = true;
    else this.lock();
  }

  onStateChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  update(delta: number): void {
    if (!this.isEnabled) {
      this.velocity.set(0, 0, 0);
      return;
    }

    const { radius, speed } = this.options;
    let forward = this.axis(FORWARD_KEYS, BACKWARD_KEYS) + this.joystick.value.y;
    let right = this.axis(RIGHT_KEYS, LEFT_KEYS) + this.joystick.value.x;
    const length = Math.hypot(forward, right);
    if (length > 1) {
      forward /= length;
      right /= length;
    }

    _euler.setFromQuaternion(this.camera.quaternion);
    _forward.set(-Math.sin(_euler.y), 0, -Math.cos(_euler.y));
    _right.set(-_forward.z, 0, _forward.x);

    _target.set(0, 0, 0).addScaledVector(_forward, forward * speed).addScaledVector(_right, right * speed);
    this.velocity.lerp(_target, 1 - Math.exp(-ACCELERATION * delta));

    _step.copy(this.velocity).multiplyScalar(delta);
    const steps = Math.ceil(_step.length() / (radius / 2));
    if (steps === 0) return;
    _step.divideScalar(steps);
    for (let i = 0; i < steps; i++) {
      this.camera.position.add(_step);
      resolveCollisions(this.camera.position, radius, this.colliders);
    }
  }

  private axis(positive: readonly string[], negative: readonly string[]): number {
    const pressed = (codes: readonly string[]) => codes.some((code) => this.keys.has(code));
    return (pressed(positive) ? 1 : 0) - (pressed(negative) ? 1 : 0);
  }

  private setTouchMode(touchMode: boolean): void {
    if (touchMode === this.touchMode) return;
    this.touchMode = touchMode;
    this.joystick.visible = touchMode && this.isEnabled;
    this.notify();
  }

  private turn(dx: number, dy: number, speed: number): void {
    _euler.setFromQuaternion(this.camera.quaternion);
    _euler.y -= dx * speed;
    _euler.x = THREE.MathUtils.clamp(_euler.x - dy * speed, -PITCH_LIMIT, PITCH_LIMIT);
    this.camera.quaternion.setFromEuler(_euler);
  }

  private readonly notify = (): void => {
    for (const fn of this.listeners) fn();
  };

  private readonly onPointerLockChange = (): void => {
    this.lastMouseMove = { size: 0, time: 0 };
    this.notify();
  };

  private readonly onMouseMove = (event: MouseEvent): void => {
    if (!this.isEnabled || !this.isLocked) return;
    const { movementX: dx, movementY: dy, timeStamp: time } = event;
    const size = Math.hypot(dx, dy);
    const previous = time - this.lastMouseMove.time > MOUSE_REST ? 0 : this.lastMouseMove.size;
    const limit = MOUSE_JUMP_MIN + MOUSE_JUMP_RATIO * previous;
    this.lastMouseMove = { size: Math.min(size, limit), time };
    if (size <= limit) this.turn(dx, dy, this.options.mouseLookSpeed);
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.setTouchMode(event.pointerType !== 'mouse');
    if (!this.isEnabled) return;

    if (event.pointerType === 'mouse') {
      if (this.isLocked) this.onTap?.(SCREEN_CENTER);
      else this.lock();
    } else if (this.look === null) {
      const { pointerId, clientX: x, clientY: y } = event;
      this.look = { pointerId, x, y, startX: x, startY: y, startTime: performance.now() };
      this.domElement.setPointerCapture(event.pointerId);
    }
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.look?.pointerId || !this.isEnabled) return;

    this.turn(event.clientX - this.look.x, event.clientY - this.look.y, this.options.touchLookSpeed);
    this.look.x = event.clientX;
    this.look.y = event.clientY;
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.look?.pointerId) return;
    const { startX, startY, startTime } = this.look;
    this.look = null;
    const isTap = Math.hypot(event.clientX - startX, event.clientY - startY) < TAP_MAX_DISTANCE && performance.now() - startTime < TAP_MAX_DURATION;
    if (isTap && event.type === 'pointerup') this.onTap?.(pointerFromEvent(event, this.domElement));
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    this.keys.add(event.code);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
    if (event.code === 'Escape' && this.lockOnEscapeUp) {
      this.lockOnEscapeUp = false;
      event.preventDefault();
      this.lock();
    }
  };

  private readonly onBlur = (): void => {
    this.keys.clear();
    this.lockOnEscapeUp = false;
  };
}
