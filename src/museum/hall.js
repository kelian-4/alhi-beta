import * as THREE from "three";
import { WALL_H, DOOR_W, DOOR_H } from "./plan.js";
import { signTexture, boardTexture } from "./textures.js";

export const LIGHT = { ambient: 1.6, hemisphere: 1.0 };

const WALL_COLOR = 0xe7e2cf;
const CEILING_COLOR = 0xf4f1e6;
const FLOOR_FALLBACK = 0x7a4a2a;
const DOOR_COLOR = 0x4a2616;
const FRAME_COLOR = 0x2b170c;
const BRASS_COLOR = 0xc9a24a;
const TILE_METERS = 4;

function addWall(group, material, width, x, z, rotY) {
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(width, WALL_H), material);
  wall.position.set(x, WALL_H / 2, z);
  wall.rotation.y = rotY;
  group.add(wall);
}

function buildFloor(plan, floorMap) {
  const material = new THREE.MeshLambertMaterial(
    floorMap ? { map: floorMap } : { color: FLOOR_FALLBACK },
  );
  if (floorMap) {
    floorMap.wrapS = THREE.RepeatWrapping;
    floorMap.wrapT = THREE.RepeatWrapping;
    floorMap.repeat.set(plan.width / TILE_METERS, plan.depth / TILE_METERS);
    floorMap.colorSpace = THREE.SRGBColorSpace;
    floorMap.anisotropy = 8;
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(plan.width, plan.depth), material);
  floor.rotation.x = -Math.PI / 2;
  return floor;
}

function buildCeiling(plan) {
  const group = new THREE.Group();
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(plan.width, plan.depth),
    new THREE.MeshLambertMaterial({ color: CEILING_COLOR }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = WALL_H;
  group.add(ceiling);

  const panelMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const columns = Math.max(2, Math.round(plan.width / 5));
  const rows = Math.max(2, Math.round(plan.depth / 5));
  for (let i = 0; i < columns; i++) {
    for (let j = 0; j < rows; j++) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.5), panelMaterial);
      panel.rotation.x = Math.PI / 2;
      panel.position.set(
        (i + 0.5) * (plan.width / columns) - plan.width / 2,
        WALL_H - 0.01,
        (j + 0.5) * (plan.depth / rows) - plan.depth / 2,
      );
      group.add(panel);
    }
  }
  return group;
}

function buildDoors(plan, materials) {
  const doors = [];
  const panelGeometry = new THREE.BoxGeometry(DOOR_W, DOOR_H, 0.08);
  const jambGeometry = new THREE.BoxGeometry(0.1, DOOR_H + 0.1, 0.12);
  const lintelGeometry = new THREE.BoxGeometry(DOOR_W + 0.2, 0.1, 0.12);
  const handleGeometry = new THREE.SphereGeometry(0.045, 12, 8);
  const signGeometry = new THREE.PlaneGeometry(1.3, 0.4);

  plan.doors.forEach((door) => {
    const group = new THREE.Group();
    group.position.set(door.x, 0, door.z);
    group.rotation.y = door.rotY;
    group.userData.period = door.period;

    const panel = new THREE.Mesh(panelGeometry, materials.door);
    panel.position.set(0, DOOR_H / 2, 0.04);
    group.add(panel);

    [-1, 1].forEach((side) => {
      const jamb = new THREE.Mesh(jambGeometry, materials.frame);
      jamb.position.set(side * (DOOR_W / 2 + 0.05), (DOOR_H + 0.1) / 2, 0.06);
      group.add(jamb);
    });
    const lintel = new THREE.Mesh(lintelGeometry, materials.frame);
    lintel.position.set(0, DOOR_H + 0.05, 0.06);
    group.add(lintel);

    const handle = new THREE.Mesh(handleGeometry, materials.brass);
    handle.position.set(DOOR_W / 2 - 0.17, 1.05, 0.12);
    group.add(handle);

    const sign = new THREE.Mesh(
      signGeometry,
      new THREE.MeshBasicMaterial({ map: signTexture(door.period) }),
    );
    sign.position.set(0, DOOR_H + 0.42, 0.02);
    group.add(sign);

    doors.push(group);
  });
  return doors;
}

function buildBoard(plan) {
  const { board, doors } = plan;
  const message =
    doors.length === 0
      ? "Aucune promotion n'est encore disponible."
      : "Choisissez une porte pour entrer dans la promotion de votre choix.";
  const white = new THREE.MeshBasicMaterial({ color: 0xfbfaf6 });
  const front = new THREE.MeshBasicMaterial({
    map: boardTexture("Archive ALI", "Africa Leadership Higher Institute", message),
  });
  const group = new THREE.Group();
  group.position.set(board.x, 0, board.z);

  const panel = new THREE.Mesh(new THREE.BoxGeometry(board.width, 1.5, 0.1), [
    white,
    white,
    white,
    white,
    front,
    white,
  ]);
  panel.position.y = 1.9;
  group.add(panel);

  const legGeometry = new THREE.BoxGeometry(0.08, 1.15, 0.08);
  const legMaterial = new THREE.MeshLambertMaterial({ color: 0x1c1c1c });
  [-1, 1].forEach((side) => {
    const leg = new THREE.Mesh(legGeometry, legMaterial);
    leg.position.set(side * (board.width / 2 - 0.2), 0.575, 0);
    group.add(leg);
  });
  return group;
}

export function buildHall(plan, { floorMap = null } = {}) {
  const group = new THREE.Group();
  const wallMaterial = new THREE.MeshLambertMaterial({ color: WALL_COLOR });
  const materials = {
    door: new THREE.MeshLambertMaterial({ color: DOOR_COLOR }),
    frame: new THREE.MeshLambertMaterial({ color: FRAME_COLOR }),
    brass: new THREE.MeshLambertMaterial({ color: BRASS_COLOR }),
  };

  group.add(buildFloor(plan, floorMap));
  group.add(buildCeiling(plan));
  addWall(group, wallMaterial, plan.width, 0, -plan.depth / 2, 0);
  addWall(group, wallMaterial, plan.width, 0, plan.depth / 2, Math.PI);
  addWall(group, wallMaterial, plan.depth, plan.width / 2, 0, -Math.PI / 2);
  addWall(group, wallMaterial, plan.depth, -plan.width / 2, 0, Math.PI / 2);

  const doors = buildDoors(plan, materials);
  doors.forEach((door) => group.add(door));
  group.add(buildBoard(plan));

  group.add(new THREE.AmbientLight(0xffffff, LIGHT.ambient));
  group.add(new THREE.HemisphereLight(0xffffff, 0x8a6a4a, LIGHT.hemisphere));

  return { group, doors };
}
