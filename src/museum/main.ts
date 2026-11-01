import * as THREE from 'three';
import './style.css';
import { prefetchImages } from './artworks/imageCache';
import { artworkOf, pickArtworkPart } from './artworks/pickArtwork';
import { isNearArtwork } from './artworks/proximity';
import { PlayerControls } from './controls/PlayerControls';
import { pickPeriod, readCatalog } from './data/catalog';
import { settings } from './data/settings';
import { onLanguageChange } from './i18n/language';
import { t } from './i18n/strings';
import { planRooms, roomTitle } from './rooms/plan';
import { RoomManager, type RoomInfo } from './rooms/RoomManager';
import { Museum } from './scene/Museum';
import { createReflectionMap } from './scene/reflections';
import { AimHint } from './ui/AimHint';
import { ArtworkCard } from './ui/ArtworkCard';
import { createControlsHint } from './ui/ControlsHint';
import { EntryScreen } from './ui/EntryScreen';
import { Minimap } from './ui/Minimap';
import { RoomMap } from './ui/RoomMap';
import { Toast } from './ui/Toast';
import { ArtworkViewer } from './viewer/ArtworkViewer';

const container = document.querySelector<HTMLElement>('#app');
if (!container) throw new Error('Élément #app introuvable');

const period = pickPeriod(readCatalog(), new URL(location.href).searchParams.get('promo'));
const plans = period ? planRooms(period.artworks, period.sections, settings.visit.perRoom) : [];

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

const rooms = new RoomManager({
  scene: museum.scene,
  renderer: museum.renderer,
  camera: museum.camera,
  room: settings.rooms,
  layout: { ...settings.rooms, ...settings.artworks },
  barriers: settings.barriers,
  hang: { maxAnisotropy, reflections, spotStrength: settings.artworks.spotStrength },
  lights: { count: settings.visit.perRoom, fadeDuration: settings.lights.fadeDuration },
  onRoomChange: (room, total) => {
    minimap.setRoom(minimapRoom(room, total));
    if (!entry.isOpen) announceRoom(room, total);
  },
});

const controls = new PlayerControls(museum.camera, museum.renderer.domElement, rooms.colliders, settings.player);
museum.onUpdate((delta) => controls.update(delta));

const entry = new EntryScreen(container, hud, controls, {
  label: period?.label ?? '',
  loadingBar: settings.loadingBar,
  onEnter: () => {
    const room = rooms.current;
    if (room) announceRoom(room, rooms.rooms.length);
  },
});
createControlsHint(container, controls);

async function createMuseum(): Promise<void> {
  rooms.plan(plans);
  const { position, lookAt } = rooms.start;
  museum.camera.position.set(position.x, settings.camera.eyeHeight, position.z);
  museum.camera.lookAt(lookAt.x, settings.camera.eyeHeight, lookAt.z);
  await rooms.enter((done, total) => entry.setProgress(done, total));
  entry.setReady();
}

function announceRoom(room: RoomInfo, total: number): void {
  toast.show(t().room.caption(room.index + 1, total, roomTitle(room)), 3000);
}

function minimapRoom(room: RoomInfo, total: number) {
  return {
    bounds: room.bounds,
    barrierDistance: settings.barriers.distance,
    doorWidth: settings.rooms.door.width,
    doors: [room.doors.previous, room.doors.next].filter((wall) => wall !== undefined),
    artWalls: room.layout.artWalls,
    walls: rooms.roomOf(room.index)!.walls,
    artworks: [...room.layout.placed],
    caption: t().room.caption(room.index + 1, total, roomTitle(room)),
  };
}

onLanguageChange(() => {
  rooms.refreshTexts();
  const room = rooms.current;
  if (room) minimap.setRoom(minimapRoom(room, rooms.rooms.length));
});

const reach = settings.barriers.distance + settings.barriers.maxDistanceFromRope;
const isNear = (group: THREE.Object3D) => isNearArtwork(group, museum.camera.position, reach);

const card = new ArtworkCard(container, controls, { view: (group) => viewer.requestStart(group) });
const viewer = new ArtworkViewer({ museum, controls, toast, parent: container, reach, options: settings.viewer });
const roomMap = new RoomMap(container, controls);
controls.onTap = (pointer) => {
  const hit = pickArtworkPart(pointer, museum.camera, rooms.artworksRoot);
  return hit ? viewer.requestStart(hit.group) : false;
};

const aimHint = new AimHint(container);
const SCREEN_CENTER = new THREE.Vector2(0, 0);
museum.onUpdate((delta) => {
  rooms.update(museum.camera.position, delta);
  viewer.update(delta);
  const exploring = controls.enabled;
  const hit = exploring ? pickArtworkPart(SCREEN_CENTER, museum.camera, rooms.artworksRoot) : null;
  const looked = hit?.group ?? null;
  const near = looked !== null && isNear(looked);
  const focused = viewer.group ?? (near ? looked : null);
  card.update(focused, exploring || (viewer.isActive && viewer.infoVisible), viewer.isActive);
  minimap.update(museum.camera, focused && artworkOf(focused).id, exploring);
  roomMap.update(museum.camera);
  aimHint.update(controls.isLocked && exploring, near ? 'view-near' : 'none');
});

function openRoomMap(): boolean {
  const room = rooms.current;
  if (!room || !controls.enabled || viewer.isActive || roomMap.isOpen) return false;
  roomMap.open(minimapRoom(room, rooms.rooms.length));
  return true;
}

document.addEventListener('keydown', (event) => {
  if (event.code !== 'KeyM' || event.repeat || event.defaultPrevented || event.target instanceof HTMLInputElement) return;
  if (openRoomMap()) event.preventDefault();
});

document.addEventListener('keydown', (event) => {
  if (event.code !== 'Enter' || event.repeat || event.target instanceof HTMLButtonElement) return;
  if (viewer.group || !controls.enabled || !card.current) return;
  viewer.requestStart(card.current);
  event.preventDefault();
});

museum.start();

if (plans.length === 0) {
  entry.setEmpty();
} else {
  prefetchImages(plans.flatMap((plan) => plan.artworks.flatMap((artwork) => artwork.image ?? [])));
  entry.begin();
  requestAnimationFrame(() => setTimeout(() => void createMuseum()));
}
