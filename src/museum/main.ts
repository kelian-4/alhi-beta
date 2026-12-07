import * as THREE from 'three';
import './style.css';
import { horizontalExtent } from './artworks/createArtwork';
import { isDecor } from './artworks/artworksData';
import { prefetchImages } from './artworks/imageCache';
import { artworkOf, pickArtworkPart } from './artworks/pickArtwork';
import { isNearArtwork } from './artworks/proximity';
import { PlayerControls } from './controls/PlayerControls';
import { readCatalog, type MuseumPeriod } from './data/catalog';
import type { Section } from './data/sections';
import { settings } from './data/settings';
import { onLanguageChange } from './i18n/language';
import { t } from './i18n/strings';
import { LIBRARY_ID, hallSpawn, planHall } from './rooms/hallPlan';
import { centerHeightFor, type LayoutOptions } from './rooms/layout';
import { roomTitle, type RoomPlan } from './rooms/plan';
import { allocateCatalogArt, supplyFor } from './rooms/artAllocator';
import { planRooms } from './rooms/roomPlans';
import { RoomManager, type RoomInfo } from './rooms/RoomManager';
import { Museum } from './scene/Museum';
import { createReflectionMap } from './scene/reflections';
import { AimHint, type AimTarget } from './ui/AimHint';
import { ArtworkCard } from './ui/ArtworkCard';
import { EntryScreen } from './ui/EntryScreen';
import { LibraryPanel, type LibraryEntry } from './ui/LibraryPanel';
import { Minimap } from './ui/Minimap';
import { RoomMap } from './ui/RoomMap';
import { Toast } from './ui/Toast';
import { ArtworkViewer } from './viewer/ArtworkViewer';

const DOOR_REACH = 3.2;
const BOOK_REACH = 2.8;
const PROMO_PREFIX = 'promo:';
const HALL_SECTION: Section = { id: 'hall', name: { fr: 'Hall', en: 'Hall' }, wall: '#d9d1be' };

const container = document.querySelector<HTMLElement>('#app');
if (!container) throw new Error('Élément #app introuvable');

const catalog = readCatalog();
const layoutOptions: LayoutOptions = { ...settings.rooms, ...settings.artworks };
const hall = planHall({
  doors: catalog.periods.map((period) => ({ id: PROMO_PREFIX + period.id, label: period.label })),
  paintings: catalog.hall.paintings,
  library: { id: LIBRARY_ID, label: t().library.name },
  fresco: catalog.hall.fresco ?? undefined,
  lecterns: catalog.hall.lecterns,
  footprint: (artwork) => {
    const extent = horizontalExtent(artwork);
    return extent.left + extent.right;
  },
  extent: horizontalExtent,
  centerHeight: (artwork) => centerHeightFor(artwork, layoutOptions),
  minGap: layoutOptions.minGap,
  barrierDistance: settings.barriers.distance,
  doorWidth: settings.rooms.door.width,
});
const allocatedArt = allocateCatalogArt(catalog.art, catalog.periods, settings.visit.perRoom);
const hallRoom: RoomPlan = { section: HALL_SECTION, artworks: hall.layout.placed.map((placed) => placed.artwork), hall };

let museum: Museum;
try {
  museum = new Museum(container);
} catch (error) {
  container.hidden = true;
  document.getElementById('museum-fallback')?.removeAttribute('hidden');
  throw error;
}

const maxAnisotropy = Math.min(museum.renderer.capabilities.getMaxAnisotropy(), museum.tier.anisotropy);
const reflections = createReflectionMap(museum.renderer);

museum.scene.add(new THREE.HemisphereLight(0xfffaf2, 0xd9d3cb, settings.lights.ambientIntensity));

const hud = document.createElement('div');
hud.className = 'hud';
container.append(hud);
const minimap = new Minimap(hud, () => openRoomMap());
const toast = new Toast(container);

let doorTarget: string | null = null;

const rooms = new RoomManager({
  scene: museum.scene,
  renderer: museum.renderer,
  camera: museum.camera,
  room: settings.rooms,
  layout: layoutOptions,
  barriers: settings.barriers,
  hang: { maxAnisotropy, reflections, spotStrength: settings.artworks.spotStrength },
  lights: { count: Math.min(Math.max(settings.visit.perRoom + 2, hall.layout.placed.length), museum.tier.spots), fadeDuration: settings.lights.fadeDuration, capped: museum.tier.spots !== Infinity },
  modelsBase: catalog.hall.modelsBase,
  outsideUrl: catalog.hall.outsideUrl,
  libraryAssets: { wood: new URL('../assets/library/wood.webp', import.meta.url).href },
  libraryCourses: catalog.courses,
  libraryLowDetail: museum.tier.name === 'basse',
  decorMax: museum.tier.decorMax,
  environment: reflections,
  onRoomChange: (room) => {
    minimap.setRoom(minimapRoom(room));
    if (!entry.isOpen) announceRoom(room);
  },
});

const controls = new PlayerControls(museum.camera, museum.renderer.domElement, rooms.colliders, settings.player);
museum.onUpdate((delta) => controls.update(delta));

const entry = new EntryScreen(container, hud, controls, {
  loadingBar: settings.loadingBar,
  onEnter: () => {
    const room = rooms.current;
    if (room) announceRoom(room);
  },
});

function periodOfDoor(id: string): MuseumPeriod | undefined {
  return catalog.periods.find((period) => PROMO_PREFIX + period.id === id);
}

async function createMuseum(): Promise<void> {
  prefetchImages(hall.layout.placed.flatMap((placed) => placed.artwork.image ?? []));
  rooms.plan([hallRoom]);
  const spawn = hallSpawn(hall);
  museum.camera.position.set(spawn.x, settings.camera.eyeHeight, spawn.z);
  museum.camera.lookAt(spawn.lookX, settings.camera.eyeHeight, spawn.lookZ);
  await rooms.enter((done, total) => entry.setProgress(done, total));
  entry.setReady();
}

function galleryTotal(): number {
  return rooms.rooms.filter((room) => !room.hall).length;
}

function captionOf(room: RoomInfo): string {
  return room.hall ? t().hall.caption : t().room.caption(room.index, galleryTotal(), roomTitle(room));
}

function announceRoom(room: RoomInfo): void {
  toast.show(captionOf(room), 3000);
}

function minimapRoom(room: RoomInfo) {
  return {
    bounds: room.bounds,
    barrierDistance: settings.barriers.distance,
    doorWidth: settings.rooms.door.width,
    openings: room.openings,
    artWalls: room.layout.artWalls,
    walls: rooms.roomOf(room.index)!.walls,
    artworks: room.layout.placed.filter((placed) => !isDecor(placed.artwork)),
    caption: captionOf(room),
  };
}

onLanguageChange(() => {
  rooms.refreshTexts();
  const room = rooms.current;
  if (room) minimap.setRoom(minimapRoom(room));
});

const doorRaycaster = new THREE.Raycaster();
function pickDoor(pointer: THREE.Vector2): { id: string; distance: number } | null {
  const room = rooms.currentRoom;
  if (!room) return null;
  museum.camera.updateMatrixWorld();
  doorRaycaster.setFromCamera(pointer, museum.camera);
  const hit = doorRaycaster.intersectObjects(Object.values(room.leaves), true).find((item) => item.object.name === 'door');
  return hit ? { id: hit.object.userData.openingId as string, distance: hit.distance } : null;
}

function openDoor(id: string): boolean {
  const period = periodOfDoor(id);
  if (!period || rooms.isLeafOpen(id)) return false;
  const plans = planRooms(period.artworks, period.sections, settings.visit.perRoom, supplyFor(period.id, allocatedArt), period.id);
  if (plans.length === 0) {
    toast.show(t().door.empty, 2500);
    return false;
  }
  const previous = rooms.openDoor;
  if (previous) rooms.closeLeaf(previous);
  if (!rooms.attach(plans, id)) return false;
  prefetchImages(plans.flatMap((plan) => plan.artworks.flatMap((artwork) => artwork.image ?? [])));
  return rooms.openLeaf(id);
}

const reach = settings.barriers.distance + settings.barriers.maxDistanceFromRope;
const isNear = (group: THREE.Object3D) => isNearArtwork(group, museum.camera.position, reach);

const card = new ArtworkCard(container, controls, { view: (group) => viewer.requestStart(group) });
const viewer = new ArtworkViewer({ museum, controls, toast, parent: container, reach, options: settings.viewer });
const roomMap = new RoomMap(container, controls);
const libraryPanel = new LibraryPanel(container, controls);

const bookRaycaster = new THREE.Raycaster();
function pickBook(pointer: THREE.Vector2): THREE.Mesh | null {
  const books = rooms.libraryBooks;
  if (books.length === 0) return null;
  museum.camera.updateMatrixWorld();
  bookRaycaster.setFromCamera(pointer, museum.camera);
  const hit = bookRaycaster.intersectObjects([...books], false)[0];
  return hit && hit.distance <= BOOK_REACH ? (hit.object as THREE.Mesh) : null;
}

function entryOf(mesh: THREE.Mesh): LibraryEntry | null {
  const ref = mesh.userData.libraryBook as { kind: 'course' | 'egg'; index: number } | undefined;
  if (!ref) return null;
  if (ref.kind === 'egg') return { kind: 'egg', index: ref.index };
  const course = rooms.libraryCourse(ref.index);
  return course ? { kind: 'course', course } : null;
}

function openBook(mesh: THREE.Mesh): boolean {
  const entry = entryOf(mesh);
  if (!entry) return false;
  libraryPanel.open(entry);
  return true;
}

let bookTarget: THREE.Mesh | null = null;

controls.onTap = (pointer) => {
  const hit = pickArtworkPart(pointer, museum.camera, rooms.artworksRoot);
  if (hit) return viewer.requestStart(hit.group);
  const door = pickDoor(pointer);
  if (door !== null && door.distance <= DOOR_REACH) return openDoor(door.id);
  const book = pickBook(pointer);
  return book !== null && openBook(book);
};

const aimHint = new AimHint(container);
const SCREEN_CENTER = new THREE.Vector2(0, 0);
museum.onUpdate((delta) => {
  rooms.update(museum.camera.position, delta);
  rooms.updateView(museum.camera, performance.now());
  viewer.update(delta);
  const exploring = controls.enabled;
  const hit = exploring ? pickArtworkPart(SCREEN_CENTER, museum.camera, rooms.artworksRoot) : null;
  const looked = hit?.group ?? null;
  const near = looked !== null && isNear(looked);
  const focused = viewer.group ?? (near ? looked : null);
  const door = exploring && !near && !viewer.isActive ? pickDoor(SCREEN_CENTER) : null;
  bookTarget = exploring && !near && !viewer.isActive && !libraryPanel.isOpen ? pickBook(SCREEN_CENTER) : null;
  rooms.setLibraryHover(bookTarget);
  doorTarget = door !== null && door.distance <= DOOR_REACH && !rooms.isLeafOpen(door.id) ? door.id : null;
  card.update(focused, exploring || (viewer.isActive && viewer.infoVisible), viewer.isActive);
  minimap.update(museum.camera, focused && artworkOf(focused).id, exploring);
  roomMap.update(museum.camera);
  const target: AimTarget = near ? 'view-near' : doorTarget ? 'open-door' : bookTarget ? 'open-book' : 'none';
  aimHint.update(controls.isLocked && exploring, target);
});

function openRoomMap(): boolean {
  const room = rooms.current;
  if (!room || !controls.enabled || viewer.isActive || roomMap.isOpen) return false;
  roomMap.open(minimapRoom(room));
  return true;
}

document.addEventListener('keydown', (event) => {
  if (event.code !== 'KeyM' || event.repeat || event.defaultPrevented || event.target instanceof HTMLInputElement) return;
  if (openRoomMap()) event.preventDefault();
});

document.addEventListener('keydown', (event) => {
  if (!['Enter', 'KeyE'].includes(event.code) || event.repeat || event.target instanceof HTMLButtonElement) return;
  if (viewer.group || !controls.enabled) return;
  if (card.current) {
    viewer.requestStart(card.current);
    event.preventDefault();
  } else if (doorTarget && openDoor(doorTarget)) {
    event.preventDefault();
  } else if (bookTarget && openBook(bookTarget)) {
    event.preventDefault();
  }
});

museum.start();
entry.begin();
requestAnimationFrame(() => setTimeout(() => void createMuseum()));
