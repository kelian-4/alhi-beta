import * as THREE from 'three';
import './style.css';
import { horizontalExtent } from './artworks/createArtwork';
import { prefetchImages } from './artworks/imageCache';
import { artworkOf, pickArtworkPart } from './artworks/pickArtwork';
import { isNearArtwork } from './artworks/proximity';
import { PlayerControls } from './controls/PlayerControls';
import { readCatalog, type MuseumPeriod } from './data/catalog';
import type { Section } from './data/sections';
import { settings } from './data/settings';
import { onLanguageChange } from './i18n/language';
import { t } from './i18n/strings';
import { doorSpawn, hallSpawn, planHall, type HallSpawn } from './rooms/hallPlan';
import { centerHeightFor, type LayoutOptions } from './rooms/layout';
import { planRooms, roomTitle, type RoomPlan } from './rooms/plan';
import { BACK_DOOR, RoomManager, type RoomInfo } from './rooms/RoomManager';
import { Museum } from './scene/Museum';
import { createReflectionMap } from './scene/reflections';
import { AimHint, type AimTarget } from './ui/AimHint';
import { ArtworkCard } from './ui/ArtworkCard';
import { createControlsHint } from './ui/ControlsHint';
import { EntryScreen } from './ui/EntryScreen';
import { Fade } from './ui/Fade';
import { Minimap } from './ui/Minimap';
import { RoomMap } from './ui/RoomMap';
import { Toast } from './ui/Toast';
import { ArtworkViewer } from './viewer/ArtworkViewer';

const DOOR_REACH = 3.2;
const PASS_DEPTH = 0.55;
const PROMO_PREFIX = 'promo:';
const HALL_SECTION: Section = { id: 'hall', name: { fr: 'Hall', en: 'Hall' }, wall: '#d9d1be' };

const container = document.querySelector<HTMLElement>('#app');
if (!container) throw new Error('Élément #app introuvable');

const catalog = readCatalog();
const layoutOptions: LayoutOptions = { ...settings.rooms, ...settings.artworks };
const hall = planHall({
  doors: catalog.periods.map((period) => ({ id: PROMO_PREFIX + period.id, label: period.label })),
  paintings: catalog.hall.paintings,
  lecterns: catalog.hall.lecterns,
  footprint: (artwork) => {
    const extent = horizontalExtent(artwork);
    return extent.left + extent.right;
  },
  extent: horizontalExtent,
  centerHeight: (artwork) => centerHeightFor(artwork, layoutOptions),
  minGap: layoutOptions.minGap,
  barrierDistance: settings.barriers.distance,
});
const hallRoom: RoomPlan = { section: HALL_SECTION, artworks: hall.layout.placed.map((placed) => placed.artwork), hall };

let museum: Museum;
try {
  museum = new Museum(container);
} catch (error) {
  container.hidden = true;
  document.getElementById('museum-fallback')?.removeAttribute('hidden');
  throw error;
}

const maxAnisotropy = museum.renderer.capabilities.getMaxAnisotropy();
const reflections = createReflectionMap(museum.renderer);

museum.scene.add(new THREE.HemisphereLight(0xfffaf2, 0xd9d3cb, settings.lights.ambientIntensity));

const hud = document.createElement('div');
hud.className = 'hud';
container.append(hud);
const minimap = new Minimap(hud, () => openRoomMap());
const toast = new Toast(container);
const fade = new Fade(container);

let busy = false;
let doorTarget: string | null = null;
let currentPeriod: MuseumPeriod | null = null;

const rooms = new RoomManager({
  scene: museum.scene,
  renderer: museum.renderer,
  camera: museum.camera,
  room: settings.rooms,
  layout: layoutOptions,
  barriers: settings.barriers,
  hang: { maxAnisotropy, reflections, spotStrength: settings.artworks.spotStrength },
  lights: { count: Math.max(settings.visit.perRoom, catalog.hall.paintings.length), fadeDuration: settings.lights.fadeDuration },
  modelsBase: catalog.hall.modelsBase,
  onRoomChange: (room, total) => {
    minimap.setRoom(minimapRoom(room, total));
    if (!entry.isOpen && !busy) announceRoom(room, total);
  },
});

const controls = new PlayerControls(museum.camera, museum.renderer.domElement, rooms.colliders, settings.player);
museum.onUpdate((delta) => controls.update(delta));

const entry = new EntryScreen(container, hud, controls, {
  loadingBar: settings.loadingBar,
  onEnter: () => {
    const room = rooms.current;
    if (room) announceRoom(room, rooms.rooms.length);
  },
});
createControlsHint(container, controls);

function periodOfDoor(id: string): MuseumPeriod | undefined {
  return catalog.periods.find((period) => PROMO_PREFIX + period.id === id);
}

function place(spawn: HallSpawn | null): void {
  const start = rooms.start;
  const x = spawn?.x ?? start.position.x;
  const z = spawn?.z ?? start.position.z;
  const lookX = spawn?.lookX ?? start.lookAt.x;
  const lookZ = spawn?.lookZ ?? start.lookAt.z;
  museum.camera.position.set(x, settings.camera.eyeHeight, z);
  museum.camera.lookAt(lookX, settings.camera.eyeHeight, lookZ);
}

async function createMuseum(): Promise<void> {
  prefetchImages(catalog.hall.paintings.flatMap((artwork) => artwork.image ?? []));
  rooms.plan([hallRoom]);
  place(hallSpawn(hall));
  await rooms.enter((done, total) => entry.setProgress(done, total));
  entry.setReady();
}

async function travel(plans: RoomPlan[], spawn: HallSpawn | null, period: MuseumPeriod | null, openDoor?: string): Promise<void> {
  busy = true;
  controls.enabled = false;
  await fade.out();
  currentPeriod = period;
  prefetchImages(plans.flatMap((plan) => plan.artworks.flatMap((artwork) => artwork.image ?? [])));
  rooms.plan(plans);
  place(spawn);
  await rooms.enter(() => {});
  if (openDoor) rooms.openLeaf(openDoor, false);
  const room = rooms.current;
  if (room) announceRoom(room, rooms.rooms.length);
  await fade.in();
  controls.enabled = true;
  busy = false;
}

function enterPromotion(period: MuseumPeriod): Promise<void> {
  const plans = planRooms(period.artworks, period.sections, settings.visit.perRoom);
  plans[0].returnDoor = true;
  return travel(plans, null, period);
}

function returnToHall(from: string): Promise<void> {
  return travel([hallRoom], doorSpawn(hall, from), null, from);
}

function captionOf(room: RoomInfo, total: number): string {
  return room.hall ? t().hall.caption : t().room.caption(room.index + 1, total, roomTitle(room));
}

function announceRoom(room: RoomInfo, total: number): void {
  toast.show(captionOf(room, total), 3000);
}

function minimapRoom(room: RoomInfo, total: number) {
  return {
    bounds: room.bounds,
    barrierDistance: settings.barriers.distance,
    doorWidth: settings.rooms.door.width,
    openings: room.openings,
    artWalls: room.layout.artWalls,
    walls: rooms.roomOf(room.index)!.walls,
    artworks: [...room.layout.placed],
    caption: captionOf(room, total),
  };
}

onLanguageChange(() => {
  rooms.refreshTexts();
  const room = rooms.current;
  if (room) minimap.setRoom(minimapRoom(room, rooms.rooms.length));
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
  if (period && period.artworks.length === 0) {
    toast.show(t().door.empty, 2500);
    return false;
  }
  return rooms.openLeaf(id);
}

function checkPassage(): void {
  const info = rooms.current;
  const room = rooms.currentRoom;
  if (busy || !info || !room) return;
  const position = museum.camera.position;
  for (const opening of info.openings) {
    if (!opening.leaf || !rooms.isLeafOpen(opening.id)) continue;
    const wall = room.walls[opening.wall];
    const offset = position.clone().sub(wall.center);
    const along = offset.dot(wall.right);
    const beyond = -offset.dot(wall.normal);
    if (Math.abs(along - opening.offset) > settings.rooms.door.width / 2 || beyond < PASS_DEPTH) continue;
    if (info.hall) {
      const period = periodOfDoor(opening.id);
      if (period) void enterPromotion(period);
    } else if (opening.id === BACK_DOOR) {
      void returnToHall(PROMO_PREFIX + (currentPeriod?.id ?? ''));
    }
    return;
  }
}

const reach = settings.barriers.distance + settings.barriers.maxDistanceFromRope;
const isNear = (group: THREE.Object3D) => isNearArtwork(group, museum.camera.position, reach);

const card = new ArtworkCard(container, controls, { view: (group) => viewer.requestStart(group) });
const viewer = new ArtworkViewer({ museum, controls, toast, parent: container, reach, options: settings.viewer });
const roomMap = new RoomMap(container, controls);
controls.onTap = (pointer) => {
  const hit = pickArtworkPart(pointer, museum.camera, rooms.artworksRoot);
  if (hit) return viewer.requestStart(hit.group);
  const door = pickDoor(pointer);
  return door !== null && door.distance <= DOOR_REACH ? openDoor(door.id) : false;
};

const aimHint = new AimHint(container);
const SCREEN_CENTER = new THREE.Vector2(0, 0);
museum.onUpdate((delta) => {
  rooms.update(museum.camera.position, delta);
  viewer.update(delta);
  const exploring = controls.enabled && !busy;
  const hit = exploring ? pickArtworkPart(SCREEN_CENTER, museum.camera, rooms.artworksRoot) : null;
  const looked = hit?.group ?? null;
  const near = looked !== null && isNear(looked);
  const focused = viewer.group ?? (near ? looked : null);
  const door = exploring && !near && !viewer.isActive ? pickDoor(SCREEN_CENTER) : null;
  doorTarget = door !== null && door.distance <= DOOR_REACH && !rooms.isLeafOpen(door.id) ? door.id : null;
  card.update(focused, exploring || (viewer.isActive && viewer.infoVisible), viewer.isActive);
  minimap.update(museum.camera, focused && artworkOf(focused).id, exploring);
  roomMap.update(museum.camera);
  const target: AimTarget = near ? 'view-near' : doorTarget ? 'open-door' : 'none';
  aimHint.update(controls.isLocked && exploring, target);
  if (exploring) checkPassage();
});

function openRoomMap(): boolean {
  const room = rooms.current;
  if (!room || !controls.enabled || busy || viewer.isActive || roomMap.isOpen) return false;
  roomMap.open(minimapRoom(room, rooms.rooms.length));
  return true;
}

document.addEventListener('keydown', (event) => {
  if (event.code !== 'KeyM' || event.repeat || event.defaultPrevented || event.target instanceof HTMLInputElement) return;
  if (openRoomMap()) event.preventDefault();
});

document.addEventListener('keydown', (event) => {
  if (!['Enter', 'KeyE'].includes(event.code) || event.repeat || event.target instanceof HTMLButtonElement) return;
  if (viewer.group || !controls.enabled || busy) return;
  if (card.current) {
    viewer.requestStart(card.current);
    event.preventDefault();
  } else if (doorTarget && openDoor(doorTarget)) {
    event.preventDefault();
  }
});

museum.start();
entry.begin();
requestAnimationFrame(() => setTimeout(() => void createMuseum()));
