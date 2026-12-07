import * as THREE from 'three';
import { clearArtworkTexture, disposeArtwork, horizontalExtent, setArtworkTexture } from '../artworks/createArtwork';
import { hangArtworks, sharedFrameMaterial, loadArtworkTexture, type HangOptions } from '../artworks/hangArtworks';
import { redrawLabel } from '../artworks/label';
import { artworkOf } from '../artworks/pickArtwork';
import { t } from '../i18n/strings';
import type { BarrierConfig } from '../scene/Barriers';
import gsap from 'gsap';
import { createLectern } from '../artworks/createLectern';
import { OUTSIDE } from '../data/outside';
import { DEFAULT_STYLE, roomStyle } from '../data/roomStyle';
import { DECOR } from '../data/decor';
import { buildDecor, preloadModels } from '../scene/decor';
import { createOutside } from '../scene/outside';
import { createOutsideScene, type OutsideScene } from '../scene/outsideScene';
import type { LibraryCourse } from '../data/catalog';
import { createLibraryScene, createReadingRoomScene, type LibraryScene, type ReadingRoomScene } from '../scene/libraryScene';
import { LIBRARY_DOOR_HALF, LIBRARY_DOOR_HEIGHT, LIBRARY_LENGTH, orderCourses, planLibrary, planReadingRoom } from './libraryPlan';
import { VIEW_INTERVAL_MS, extraWanted, isSeen, levelFor, wantsImages } from './viewPolicy';
import { roomBox, seenBy, viewFrustum } from './viewCulling';
import { planOutside } from './outsidePlan';
import { createRoom, type Opening, type Room, type RoomConfig } from '../scene/Room';
import { shiftBranch } from './branchPlan';
import { artSpansOf, createDecorMemory, limitDecor, planRoomDecor, type DecorItem, type DecorMemory, type Rect } from './decorPlan';
import type { PlacedLectern } from './hallPlan';
import { planFloor, type PlacedRoom } from './floorPlan';
import type { LayoutOptions } from './layout';
import { LightPool } from './LightPool';
import { roomTitle, type RoomPlan } from './plan';

export interface RoomInfo extends Pick<RoomPlan, 'section' | 'part'>, PlacedRoom {
  index: number;
  hall: boolean;
  library: boolean;
  seed: number;
  outside: boolean;
  kind?: 'intro';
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
  lights: { count: number; fadeDuration: number; capped?: boolean };
  modelsBase: string;
  outsideUrl: string;
  libraryAssets?: { wood?: string };
  decorMax?: number;
  libraryCourses?: readonly LibraryCourse[];
  libraryLowDetail?: boolean;
  environment?: THREE.Texture;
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
  outside: THREE.Mesh | null;
  outsideScene: OutsideScene | null;
  library: LibraryScene | null;
  reading: ReadingRoomScene | null;
  lastSeen: number;
  outsideSeen: number;
  librarySeen: number;
  readingSeen: number;
}

const START_DISTANCE = 1.5;
const LEAF_OPEN_ANGLE = 1.75;
const LEAF_OPEN_DURATION = 0.9;

export class RoomManager {
  readonly artworksRoot = new THREE.Group();
  readonly colliders: THREE.Box3[] = [];
  private readonly options: RoomManagerOptions;
  private readonly roomsGroup = new THREE.Group();
  private lastView = -Infinity;
  private lightsFor: THREE.Group | null = null;
  private readonly lights: LightPool;
  private slots: Slot[] = [];
  private currentIndex = -1;
  private branchDoor: string | null = null;
  private readonly uploadQueue: (() => void)[] = [];

  constructor(options: RoomManagerOptions) {
    this.options = options;
    this.roomsGroup.name = 'rooms';
    this.artworksRoot.name = 'artworks';
    options.scene.add(this.roomsGroup, this.artworksRoot);
    this.lights = new LightPool(options.scene, options.lights.count, options.lights.fadeDuration, options.lights.capped);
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

  get libraryBooks(): readonly THREE.Mesh[] {
    return this.slots.find((slot) => slot.info.hall)?.reading?.pickables ?? [];
  }

  setLibraryHover(mesh: THREE.Mesh | null): void {
    this.slots.find((slot) => slot.info.hall)?.reading?.setHovered(mesh);
  }

  libraryCourse(index: number): LibraryCourse | undefined {
    return orderCourses(this.options.libraryCourses ?? [])[index];
  }

  get currentRoom(): Room | null {
    return this.slots[this.currentIndex]?.room ?? null;
  }

  isLeafOpen(id: string): boolean {
    return this.slots[0]?.opened.has(id) ?? false;
  }

  openLeaf(id: string, animate = true): boolean {
    const slot = this.slots[0];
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

  closeLeaf(id: string): void {
    const slot = this.slots[0];
    const leaf = slot?.room?.leaves[id];
    if (!slot || !leaf || !slot.opened.delete(id)) return;
    const box = slot.room!.leafColliders[id];
    if (box && !this.colliders.includes(box)) this.colliders.push(box);
    gsap.to(leaf.rotation, { y: 0, duration: LEAF_OPEN_DURATION, ease: 'power2.inOut' });
  }

  get openDoor(): string | null {
    return this.branchDoor;
  }

  attach(plans: readonly RoomPlan[], doorId: string): boolean {
    const hall = this.slots[0];
    if (!hall?.info.hall || plans.length === 0 || this.currentIndex !== 0) return false;
    const opening = hall.info.openings.find((item) => item.id === doorId);
    if (!opening) return false;
    this.detach();

    const thickness = this.options.room.wallThickness;
    const floor = planFloor(plans, { ...this.options.layout, wallThickness: thickness });
    const shifted = shiftBranch(floor, hall.info.bounds, opening.offset, thickness);
    const memory = createDecorMemory();
    const slots = plans.map((plan, position) => this.makeSlot(this.slots.length + position, plan, shifted[position], memory));
    this.slots.push(...slots);
    this.branchDoor = doorId;
    for (const slot of slots.slice(0, 2)) this.warmDecor(slot);
    this.arrange(this.currentIndex);
    this.refreshImages(this.currentIndex, performance.now());
    return true;
  }

  detach(): void {
    for (const slot of this.slots.slice(1)) this.teardown(slot);
    this.slots = this.slots.slice(0, 1);
    this.branchDoor = null;
  }

  plan(plans: readonly RoomPlan[]): void {
    for (const slot of this.slots) this.teardown(slot);
    this.lights.assign([]);
    this.currentIndex = -1;
    this.branchDoor = null;
    const hall = plans.length === 1 ? plans[0].hall : undefined;
    const floor: PlacedRoom[] = hall
      ? [{ bounds: hall.bounds, doors: {}, layout: hall.layout }]
      : planFloor(plans, { ...this.options.layout, wallThickness: this.options.room.wallThickness });
    const memory = createDecorMemory();
    this.slots = plans.map((plan, index) => this.makeSlot(index, plan, floor[index], memory));
  }

  private makeSlot(index: number, plan: RoomPlan, placed: PlacedRoom, memory: DecorMemory): Slot {
    const hall = plan.hall;
    const openings: Opening[] = hall
      ? hall.openings
      : [placed.doors.previous, placed.doors.next]
          .filter((wall) => wall !== undefined)
          .map((wall) => ({ id: wall, wall, offset: 0 }));
    const lecterns: PlacedLectern[] = hall ? hall.lecterns : [];
    const decor = hall ? hall.decor : this.decorFor(plan, placed, openings, lecterns, memory);
    return {
      info: {
        index,
        section: plan.section,
        part: plan.part,
        kind: plan.kind,
        hall: Boolean(hall),
        library: Boolean(hall?.library),
        seed: plan.seed ?? 0,
        outside: Boolean(hall?.outside),
        decor,
        lecterns,
        openings,
        labels: hall?.labels ?? {},
        ...placed,
      },
      room: null,
      artworks: null,
      images: 'none',
      generation: 0,
      opened: new Set<string>(),
      decor: null,
      decorColliders: [],
      lecterns: null,
      lecternColliders: [],
      outside: null,
      outsideScene: null,
      library: null,
      reading: null,
      lastSeen: performance.now(),
      outsideSeen: performance.now(),
      librarySeen: performance.now(),
      readingSeen: 0,
    };
  }

  private decorFor(plan: RoomPlan, placed: PlacedRoom, openings: readonly Opening[], lecterns: readonly PlacedLectern[], memory: DecorMemory): DecorItem[] {
    const { bounds } = placed;
    const obstacles: Rect[] = lecterns.map((item) => ({ minX: item.x - item.radius, maxX: item.x + item.radius, minZ: item.z - item.radius, maxZ: item.z + item.radius }));
    const group = placed.layout.placed.find((item) => item.artwork.role === 'group');
    const centerX = (bounds.west + bounds.east) / 2;
    const centerZ = (bounds.north + bounds.south) / 2;
    const focus = group
      ? { nord: { x: centerX, z: bounds.north }, sud: { x: centerX, z: bounds.south }, ovest: { x: bounds.west, z: centerZ }, est: { x: bounds.east, z: centerZ } }[group.wall]
      : undefined;
    return planRoomDecor(
      {
        bounds,
        openings,
        artWalls: placed.layout.artWalls,
        barrierDistance: this.options.barriers.distance,
        doorWidth: this.options.room.door.width,
        obstacles,
        artSpans: artSpansOf(placed.layout.placed, bounds, (item) => horizontalExtent(item.artwork)),
      },
      { seed: plan.seed ?? 0, focus, memory, wallHeight: this.options.room.height },
    );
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
    const now = performance.now();
    this.currentIndex = index;
    this.slots[index].lastSeen = now;
    this.arrange(index, now);
    this.refreshImages(index, now);
    const current = this.slots[index];
    this.lights.assign(current.artworks?.children ?? []);
    this.lightsFor = current.artworks;
    this.options.onRoomChange(current.info, this.slots.length);
  }

  updateView(camera: THREE.PerspectiveCamera, now: number): void {
    if (this.currentIndex < 0 || now - this.lastView < VIEW_INTERVAL_MS) return;
    this.lastView = now;
    const { height } = this.options.room;
    const frustum = viewFrustum(camera);
    const inView = seenBy(frustum, this.slots.map((slot) => roomBox(slot.info.bounds, height)));
    this.slots.forEach((slot, index) => {
      if (inView[index] || index === this.currentIndex) slot.lastSeen = now;
    });
    const hall = this.slots.find((slot) => slot.info.hall && slot.room);
    if (hall) {
      const { bounds } = hall.info;
      const { door } = this.options.room;
      const centerX = (bounds.west + bounds.east) / 2;
      const centerZ = (bounds.north + bounds.south) / 2;
      const slack = 0.4;
      const glassDoor = new THREE.Box3(
        new THREE.Vector3(centerX - door.width / 2 - slack, 0, bounds.south - slack),
        new THREE.Vector3(centerX + door.width / 2 + slack, door.height + slack, bounds.south + slack),
      );
      if (frustum.intersectsBox(glassDoor)) hall.outsideSeen = now;
      if (extraWanted(now, hall.outsideSeen, false)) this.ensureOutside(hall);
      else this.dropOutside(hall);
      const libraryDoor = new THREE.Box3(
        new THREE.Vector3(bounds.west - slack, 0, centerZ - door.width / 2 - slack),
        new THREE.Vector3(bounds.west + slack, door.height + slack, centerZ + door.width / 2 + slack),
      );
      if (frustum.intersectsBox(libraryDoor)) hall.librarySeen = now;
      if (extraWanted(now, hall.librarySeen, this.currentIndex === hall.info.index)) this.ensureLibrary(hall);
      else this.dropLibrary(hall);
      const readingX = bounds.west - this.options.room.wallThickness - LIBRARY_LENGTH;
      const readingDoor = new THREE.Box3(
        new THREE.Vector3(readingX - 0.4, 0, centerZ - LIBRARY_DOOR_HALF - slack),
        new THREE.Vector3(readingX + 0.4, LIBRARY_DOOR_HEIGHT + slack, centerZ + LIBRARY_DOOR_HALF + slack),
      );
      if (frustum.intersectsBox(readingDoor)) hall.readingSeen = now;
      const inLibrary = camera.position.x < bounds.west - this.options.room.wallThickness / 2;
      if (extraWanted(now, hall.readingSeen, inLibrary)) this.ensureReading(hall);
      else this.dropReading(hall);
    }
    this.arrange(this.currentIndex, now);
    this.refreshImages(this.currentIndex, now);
    const group = this.slots[this.currentIndex]?.artworks ?? null;
    if (group !== this.lightsFor) {
      this.lights.assign(group?.children ?? []);
      this.lightsFor = group;
    }
  }

  private refreshImages(index: number, now: number): void {
    const { imageRadius, buildRadius, shellRadius } = this.options.room;
    for (const slot of this.slots) {
      const distance = Math.abs(slot.info.index - index);
      const seen = isSeen(now, slot.lastSeen);
      const level = levelFor(distance, seen, { buildRadius, shellRadius });
      if (wantsImages(level, distance, seen, imageRadius)) void this.loadImages(slot);
      else this.unloadImages(slot);
    }
  }

  private arrange(index: number, now = performance.now()): void {
    const { shellRadius, buildRadius } = this.options.room;
    for (const slot of this.slots) {
      const distance = Math.abs(slot.info.index - index);
      const level = levelFor(distance, isSeen(now, slot.lastSeen), { buildRadius, shellRadius });
      if (level === 'furnished') this.furnish(slot);
      else if (level === 'shell') {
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
    const number = (room: RoomInfo) => room.index + 1 - (this.slots[0]?.info.hall ? 1 : 0);
    if (previous?.hall && info.doors.previous) signs[info.doors.previous] = t().door.back;
    else if (previous && info.doors.previous) signs[info.doors.previous] = t().room.previousSign(number(previous), roomTitle(previous));
    if (next && info.doors.next) signs[info.doors.next] = t().room.nextSign(number(next), roomTitle(next));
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
      style: info.hall ? DEFAULT_STYLE : roomStyle(info.seed, info.section.wall),
      barriers: this.options.barriers,
      maxAnisotropy: this.options.hang.maxAnisotropy,
      reflections: this.options.hang.reflections,
    });
    slot.room = room;
    this.roomsGroup.add(room.group);
  }

  private ensureOutside(slot: Slot): void {
    const { room, info } = slot;
    if (!room || !info.outside || slot.outsideScene) return;
    const centerX = (info.bounds.west + info.bounds.east) / 2;
    slot.outside = createOutside(this.options.outsideUrl, new THREE.Vector3(centerX, OUTSIDE.eye, info.bounds.south + 4));
    room.group.add(slot.outside);
    slot.outsideScene = createOutsideScene(
      planOutside({
        bounds: info.bounds,
        doorX: centerX,
        doorWidth: this.options.room.door.width,
        wallThickness: this.options.room.wallThickness,
        wallHeight: this.options.room.height,
      }),
      { modelsBase: this.options.modelsBase, environment: this.options.environment },
    );
    room.group.add(slot.outsideScene.group);
  }

  private dropOutside(slot: Slot): void {
    slot.outsideScene?.dispose();
    slot.outsideScene = null;
    if (!slot.outside) return;
    const material = slot.outside.material as THREE.MeshBasicMaterial;
    slot.outside.removeFromParent();
    slot.outside.geometry.dispose();
    material.map?.dispose();
    material.dispose();
    slot.outside = null;
  }

  private ensureLibrary(slot: Slot): void {
    const { room, info } = slot;
    if (!room || !info.library || slot.library) return;
    slot.library = createLibraryScene(planLibrary({ bounds: info.bounds, wallThickness: this.options.room.wallThickness }), { name: t().library.name });
    room.group.add(slot.library.group);
    this.colliders.push(...slot.library.colliders);
  }

  private dropLibrary(slot: Slot): void {
    if (!slot.library) return;
    const gone = new Set(slot.library.colliders);
    this.colliders.splice(0, this.colliders.length, ...this.colliders.filter((collider) => !gone.has(collider)));
    slot.library.dispose();
    slot.library = null;
  }

  private ensureReading(slot: Slot): void {
    const { room, info } = slot;
    if (!room || !info.library || slot.reading) return;
    const courses = orderCourses(this.options.libraryCourses ?? []);
    const plan = planReadingRoom({ bounds: info.bounds, wallThickness: this.options.room.wallThickness, courseCount: courses.length });
    slot.reading = createReadingRoomScene(plan, { anisotropy: this.options.hang.maxAnisotropy, woodUrl: this.options.libraryAssets?.wood, courses, lowDetail: this.options.libraryLowDetail });
    room.group.add(slot.reading.group);
    this.colliders.push(...slot.reading.colliders);
  }

  private dropReading(slot: Slot): void {
    if (!slot.reading) return;
    const gone = new Set(slot.reading.colliders);
    this.colliders.splice(0, this.colliders.length, ...this.colliders.filter((collider) => !gone.has(collider)));
    slot.reading.dispose();
    slot.reading = null;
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
    if (slot.info.hall && this.branchDoor && this.slots[0] === slot) this.openLeaf(this.branchDoor, false);
    for (const id of slot.opened) this.releaseLeafCollider(room, id);
  }

  private releaseLeafCollider(room: Room, id: string): void {
    const box = room.leafColliders[id];
    const position = box ? this.colliders.indexOf(box) : -1;
    if (position >= 0) this.colliders.splice(position, 1);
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
    const built = await buildDecor(this.visibleDecor(slot), this.options.modelsBase, this.options.environment);
    if (slot.generation !== generation || !slot.room || !slot.artworks) return;
    await this.warmGpu(built.group);
    if (slot.generation !== generation || !slot.room || !slot.artworks) return;
    slot.room.group.add(built.group);
    slot.decor = built.group;
    slot.decorColliders = built.colliders;
    this.colliders.push(...built.colliders);
  }

  private visibleDecor(slot: Slot): DecorItem[] {
    return limitDecor(slot.info.decor, this.options.decorMax ?? Infinity);
  }

  readonly warmedModels: string[] = [];

  private warmDecor(slot: Slot): void {
    const items = this.visibleDecor(slot);
    if (items.length === 0) return;
    for (const item of items) {
      const url = `${this.options.modelsBase}/${DECOR[item.model].file}`;
      if (!this.warmedModels.includes(url)) this.warmedModels.push(url);
    }
    void preloadModels(items, this.options.modelsBase, this.options.environment);
  }

  private async warmGpu(group: THREE.Object3D): Promise<void> {
    const { renderer, camera, scene } = this.options;
    const textures = new Set<THREE.Texture>();
    group.traverse((object) => {
      const materials = [(object as THREE.Mesh).material ?? []].flat();
      for (const material of materials) {
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
      }
    });
    await Promise.all([...textures].map((texture) => new Promise<void>((resolve) => this.uploadQueue.push(() => (renderer.initTexture(texture), resolve())))));
    try {
      await renderer.compileAsync(group, camera, scene);
    } catch {
      return;
    }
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
    this.dropOutside(slot);
    this.dropLibrary(slot);
    this.dropReading(slot);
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
