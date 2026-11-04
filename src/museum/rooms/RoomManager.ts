import * as THREE from 'three';
import { clearArtworkTexture, disposeArtwork, setArtworkTexture } from '../artworks/createArtwork';
import { hangArtworks, sharedFrameMaterial, loadArtworkTexture, type HangOptions } from '../artworks/hangArtworks';
import { redrawLabel } from '../artworks/label';
import { artworkOf } from '../artworks/pickArtwork';
import { t } from '../i18n/strings';
import type { BarrierConfig } from '../scene/Barriers';
import gsap from 'gsap';
import { createLectern } from '../artworks/createLectern';
import { buildDecor } from '../scene/decor';
import { createRoom, type Opening, type Room, type RoomConfig } from '../scene/Room';
import type { DecorItem } from './decorPlan';
import type { PlacedLectern } from './hallPlan';
import { planFloor, type PlacedRoom } from './floorPlan';
import type { LayoutOptions } from './layout';
import { LightPool } from './LightPool';
import { roomTitle, type RoomPlan } from './plan';

export interface RoomInfo extends Pick<RoomPlan, 'section' | 'part'>, PlacedRoom {
  index: number;
  hall: boolean;
  decor: DecorItem[];
  lecterns: PlacedLectern[];
  openings: Opening[];
  labels: Record<string, string>;
}

export interface RoomManagerOptions {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  camera: THREE.Camera;
  room: RoomConfig & {
    shellRadius: number;
    buildRadius: number;
    imageRadius: number;
  };
  layout: LayoutOptions;
  barriers: BarrierConfig;
  hang: HangOptions;
  lights: { count: number; fadeDuration: number };
  modelsBase: string;
  onRoomChange: (room: RoomInfo, total: number) => void;
}

interface Slot {
  info: RoomInfo;
  room: Room | null;
  artworks: THREE.Group | null;
  images: 'none' | 'loading' | 'loaded';
  generation: number;
  opened: Set<string>;
  decor: THREE.Object3D | null;
  decorColliders: THREE.Box3[];
  lecterns: THREE.Group | null;
  lecternColliders: THREE.Box3[];
}

const START_DISTANCE = 1.5;
const LEAF_OPEN_ANGLE = 1.75;
const LEAF_OPEN_DURATION = 0.9;
export const BACK_DOOR = 'retour';

export class RoomManager {
  readonly artworksRoot = new THREE.Group();
  readonly colliders: THREE.Box3[] = [];
  private readonly options: RoomManagerOptions;
  private readonly roomsGroup = new THREE.Group();
  private readonly lights: LightPool;
  private slots: Slot[] = [];
  private currentIndex = -1;
  private readonly uploadQueue: (() => void)[] = [];

  constructor(options: RoomManagerOptions) {
    this.options = options;
    this.roomsGroup.name = 'rooms';
    this.artworksRoot.name = 'artworks';
    options.scene.add(this.roomsGroup, this.artworksRoot);
    this.lights = new LightPool(options.scene, options.lights.count, options.lights.fadeDuration);
    options.renderer.domElement.addEventListener('webglcontextrestored', () => this.reloadImages());
  }

  get rooms(): readonly RoomInfo[] {
    return this.slots.map((slot) => slot.info);
  }

  get current(): RoomInfo | null {
    return this.slots[this.currentIndex]?.info ?? null;
  }

  get start(): { position: THREE.Vector3; lookAt: THREE.Vector3 } {
    const bounds = this.slots[0]?.info.bounds ?? { west: 0, east: 0, south: 0, north: 0 };
    const x = (bounds.west + bounds.east) / 2;
    const z = bounds.south - START_DISTANCE;
    return { position: new THREE.Vector3(x, 0, z), lookAt: new THREE.Vector3(x, 0, z - 10) };
  }

  roomOf(index: number): Room | null {
    return this.slots[index]?.room ?? null;
  }

  get currentRoom(): Room | null {
    return this.slots[this.currentIndex]?.room ?? null;
  }

  isLeafOpen(id: string): boolean {
    return this.slots[this.currentIndex]?.opened.has(id) ?? false;
  }

  openLeaf(id: string, animate = true): boolean {
    const slot = this.slots[this.currentIndex];
    const leaf = slot?.room?.leaves[id];
    if (!slot || !leaf || slot.opened.has(id)) return false;
    slot.opened.add(id);
    const box = slot.room!.leafColliders[id];
    const position = box ? this.colliders.indexOf(box) : -1;
    if (position >= 0) this.colliders.splice(position, 1);
    if (animate) gsap.to(leaf.rotation, { y: LEAF_OPEN_ANGLE, duration: LEAF_OPEN_DURATION, ease: 'power2.inOut' });
    else leaf.rotation.y = LEAF_OPEN_ANGLE;
    return true;
  }

  plan(plans: readonly RoomPlan[]): void {
    for (const slot of this.slots) this.teardown(slot);
    this.lights.assign([]);
    this.currentIndex = -1;

    const hall = plans.length === 1 ? plans[0].hall : undefined;
    const floor: PlacedRoom[] = hall
      ? [{ bounds: hall.bounds, doors: {}, layout: hall.layout }]
      : planFloor(plans, { ...this.options.layout, wallThickness: this.options.room.wallThickness });
    this.slots = plans.map((plan, index) => {
      const placed = floor[index];
      const openings: Opening[] = hall
        ? hall.openings
        : [placed.doors.previous, placed.doors.next]
            .filter((wall) => wall !== undefined)
            .map((wall) => ({ id: wall, wall, offset: 0 }));
      if (!hall && index === 0 && plan.returnDoor) openings.push({ id: BACK_DOOR, wall: 'sud', offset: 0, leaf: true });
      return {
        info: { index, section: plan.section, part: plan.part, hall: Boolean(hall), decor: hall?.decor ?? [], lecterns: hall?.lecterns ?? [], openings, labels: hall?.labels ?? {}, ...placed },
        room: null,
        artworks: null,
        images: 'none',
        generation: 0,
        opened: new Set<string>(),
        decor: null,
        decorColliders: [],
        lecterns: null,
        lecternColliders: [],
      };
    });
  }

  async enter(onProgress: (done: number, total: number) => void): Promise<void> {
    const slots = this.slots;
    if (slots.length === 0) return;
    const first = slots[0];
    this.arrange(0);
    let images = 0;
    let total = first.artworks!.children.length;
    let compiled = false;
    const report = () => onProgress(images + (compiled ? 1 : 0), total + 1);
    report();
    await Promise.all([
      this.prepareGpu().then(() => {
        compiled = true;
        report();
      }),
      this.loadImages(first, (loaded, count) => {
        images = loaded;
        total = count;
        report();
      }),
    ]);
    if (this.slots === slots) this.setCurrent(0);
  }

  private async prepareGpu(): Promise<void> {
    const { renderer, scene, camera } = this.options;
    this.roomsGroup.visible = false;
    this.artworksRoot.visible = false;
    const textures = new Set<THREE.Texture>();
    scene.traverse((object) => {
      const materials = [(object as THREE.Mesh).material ?? []].flat();
      for (const material of materials) {
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
      }
    });
    const uploads = [...textures].map(
      (texture) => new Promise<void>((resolve) => this.uploadQueue.push(() => (renderer.initTexture(texture), resolve()))),
    );
    await Promise.all([renderer.compileAsync(scene, camera), ...uploads]);
    this.roomsGroup.visible = true;
    this.artworksRoot.visible = true;
  }

  update(position: THREE.Vector3, delta: number): void {
    this.lights.update(delta);
    this.uploadQueue.shift()?.();
    if (this.currentIndex < 0) return;
    const index = this.roomAt(position);
    if (index !== this.currentIndex) this.setCurrent(index);
  }

  private roomAt({ x, z }: THREE.Vector3): number {
    const half = this.options.room.wallThickness / 2;
    const index = this.slots.findIndex(({ info: { bounds } }) => {
      return x >= bounds.west - half && x < bounds.east + half && z <= bounds.south + half && z > bounds.north - half;
    });
    return index >= 0 ? index : this.currentIndex;
  }

  private setCurrent(index: number): void {
    this.currentIndex = index;
    this.arrange(index);
    const { imageRadius } = this.options.room;
    for (const slot of this.slots) {
      if (Math.abs(slot.info.index - index) <= imageRadius) void this.loadImages(slot);
      else this.unloadImages(slot);
    }
    const current = this.slots[index];
    this.lights.assign(current.artworks?.children ?? []);
    this.options.onRoomChange(current.info, this.slots.length);
  }

  private arrange(index: number): void {
    const { shellRadius, buildRadius } = this.options.room;
    for (const slot of this.slots) {
      const distance = Math.abs(slot.info.index - index);
      if (distance <= buildRadius) this.furnish(slot);
      else if (distance <= shellRadius) {
        this.build(slot);
        this.unfurnish(slot);
      } else this.teardown(slot);
    }
    this.closeDoorsToEmptyRooms();
  }

  private closeDoorsToEmptyRooms(): void {
    for (const slot of this.slots) {
      const { index, doors } = slot.info;
      if (doors.previous) slot.room?.setDoorClosed(doors.previous, !this.slots[index - 1]?.room);
      if (doors.next) slot.room?.setDoorClosed(doors.next, !this.slots[index + 1]?.room);
    }
  }

  refreshTexts(): void {
    for (const slot of this.slots) {
      slot.room?.setSigns(this.signsOf(slot.info));
      for (const group of slot.artworks?.children ?? []) {
        const label = group.getObjectByName('label');
        if (label instanceof THREE.Mesh) redrawLabel(label, artworkOf(group));
      }
    }
  }

  private signsOf(info: RoomInfo): Partial<Record<string, string>> {
    if (info.hall) return { ...info.labels };
    const previous = this.slots[info.index - 1]?.info;
    const next = this.slots[info.index + 1]?.info;
    const signs: Partial<Record<string, string>> = {};
    if (info.openings.some((opening) => opening.id === BACK_DOOR)) signs[BACK_DOOR] = t().door.back;
    if (previous && info.doors.previous) signs[info.doors.previous] = t().room.previousSign(previous.index + 1, roomTitle(previous));
    if (next && info.doors.next) signs[info.doors.next] = t().room.nextSign(next.index + 1, roomTitle(next));
    return signs;
  }

  private build(slot: Slot): void {
    if (slot.room) return;
    const { info } = slot;
    const room = createRoom({
      config: this.options.room,
      bounds: info.bounds,
      openings: info.openings,
      artWalls: info.layout.artWalls,
      signs: this.signsOf(info),
      wallColor: info.section.wall,
      barriers: this.options.barriers,
      maxAnisotropy: this.options.hang.maxAnisotropy,
      reflections: this.options.hang.reflections,
    });
    slot.room = room;
    this.roomsGroup.add(room.group);
  }

  private furnish(slot: Slot): void {
    this.build(slot);
    const room = slot.room!;
    if (slot.artworks) return;
    room.setBarriers(true);
    this.colliders.push(...room.colliders);
    slot.artworks = hangArtworks(slot.info.layout.placed, room, this.options.hang);
    this.artworksRoot.add(slot.artworks);
    this.addLecterns(slot);
    void this.addDecor(slot);
  }

  private addLecterns(slot: Slot): void {
    if (slot.info.lecterns.length === 0) return;
    const context = { frameMaterial: sharedFrameMaterial(this.options.hang), maxAnisotropy: this.options.hang.maxAnisotropy };
    const group = new THREE.Group();
    group.name = 'lecterns';
    for (const placed of slot.info.lecterns) {
      const { root, collider } = createLectern(placed, context);
      group.add(root);
      slot.lecternColliders.push(collider);
    }
    slot.lecterns = group;
    this.artworksRoot.add(group);
    this.colliders.push(...slot.lecternColliders);
  }

  private async addDecor(slot: Slot): Promise<void> {
    if (slot.info.decor.length === 0) return;
    const generation = slot.generation;
    const built = await buildDecor(slot.info.decor, this.options.modelsBase);
    if (slot.generation !== generation || !slot.room || !slot.artworks) return;
    slot.room.group.add(built.group);
    slot.decor = built.group;
    slot.decorColliders = built.colliders;
    this.colliders.push(...built.colliders);
  }

  private unfurnish(slot: Slot): void {
    const { room, artworks } = slot;
    if (!room || !artworks) return;
    slot.generation++;
    slot.images = 'none';
    slot.artworks = null;

    slot.decor?.removeFromParent();
    slot.decor = null;
    if (slot.lecterns) {
      this.artworksRoot.remove(slot.lecterns);
      for (const root of slot.lecterns.children) disposeArtwork(root.userData.board);
      slot.lecterns = null;
    }
    const removed = new Set([...room.colliders, ...slot.decorColliders, ...slot.lecternColliders]);
    slot.decorColliders = [];
    slot.lecternColliders = [];
    const kept = this.colliders.filter((collider) => !removed.has(collider));
    this.colliders.splice(0, this.colliders.length, ...kept);
    room.setBarriers(false);
    this.artworksRoot.remove(artworks);
    for (const group of artworks.children) disposeArtwork(group);
  }

  private teardown(slot: Slot): void {
    const { room } = slot;
    if (!room) return;
    this.unfurnish(slot);
    slot.room = null;
    slot.opened.clear();
    this.roomsGroup.remove(room.group);
    room.dispose();
  }

  private async loadImages(slot: Slot, onProgress?: (loaded: number, total: number) => void): Promise<void> {
    if (slot.images !== 'none' || !slot.artworks) return;
    slot.images = 'loading';
    const generation = slot.generation;
    const groups = [...slot.artworks.children];
    let loaded = 0;
    onProgress?.(loaded, groups.length);
    await Promise.all(
      groups.map(async (group) => {
        const texture = await loadArtworkTexture(artworkOf(group), this.options.hang.maxAnisotropy);
        await new Promise<void>((resolve) => this.uploadQueue.push(resolve));
        if (slot.generation !== generation) {
          texture.dispose();
          return;
        }
        this.options.renderer.initTexture(texture);
        setArtworkTexture(group, texture);
        onProgress?.(++loaded, groups.length);
      }),
    );
    if (slot.generation === generation) slot.images = 'loaded';
  }

  private unloadImages(slot: Slot): void {
    if (slot.images === 'none') return;
    slot.generation++;
    slot.images = 'none';
    for (const group of slot.artworks?.children ?? []) clearArtworkTexture(group);
  }

  private reloadImages(): void {
    for (const slot of this.slots) {
      this.unloadImages(slot);
      if (this.currentIndex >= 0 && Math.abs(slot.info.index - this.currentIndex) <= this.options.room.imageRadius) void this.loadImages(slot);
    }
  }
}
