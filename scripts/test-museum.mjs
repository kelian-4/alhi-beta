#!/usr/bin/env node
import assert from "node:assert/strict";
import * as THREE from "three";
import { planHall, moveVector, resolveMove, WALL_H, PLAYER_RADIUS, MAX_NORTH, SPACING } from "../src/museum/plan.js";

let checks = 0;
const ok = (label) => { checks++; console.log(`  OK  ${label}`); };
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const periods = (n) => Array.from({ length: n }, (_, i) => `${2025 + i}-${2026 + i}`);

console.log("Test du musee\n");

{
  const empty = planHall([]);
  assert.equal(empty.doors.length, 0);
  assert.ok(empty.width >= 14 && empty.depth >= 14);
  ok("plan : aucune promotion, hall minimal sans porte");

  const two = planHall(periods(2));
  assert.deepEqual(two.doors.map((d) => d.period), periods(2));
  assert.ok(two.doors.every((d) => d.wall === "north" && d.z === -two.depth / 2));
  near(two.doors[0].x, -SPACING / 2);
  near(two.doors[1].x, SPACING / 2);
  ok("plan : deux promotions, portes centrees sur le mur nord, dans l'ordre");

  const nine = planHall(periods(9));
  const by = (wall) => nine.doors.filter((d) => d.wall === wall);
  assert.equal(by("north").length, MAX_NORTH);
  assert.equal(by("east").length, 2);
  assert.equal(by("west").length, 1);
  assert.equal(new Set(nine.doors.map((d) => d.period)).size, 9);
  assert.ok(by("east").every((d) => d.x === nine.width / 2));
  assert.ok(by("west").every((d) => d.x === -nine.width / 2));
  ok("plan : neuf promotions, debordement sur les murs est puis ouest, aucune porte perdue");

  for (const n of [0, 1, 6, 7, 14, 25]) {
    const p = planHall(periods(n));
    assert.equal(p.doors.length, n);
    assert.ok(p.spawn.x > p.bounds.minX && p.spawn.x < p.bounds.maxX && p.spawn.z > p.bounds.minZ && p.spawn.z < p.bounds.maxZ);
    const all = [...p.doors].map((d) => [Math.abs(d.x) <= p.width / 2, Math.abs(d.z) <= p.depth / 2]);
    assert.ok(all.every(([a, b]) => a && b));
    for (const wall of ["north", "east", "west"]) {
      const along = p.doors.filter((d) => d.wall === wall).map((d) => (wall === "north" ? d.x : d.z)).sort((x, y) => x - y);
      along.forEach((v, i) => i > 0 && assert.ok(v - along[i - 1] >= SPACING - 1e-9, `portes trop proches (${wall}, n=${n})`));
    }
  }
  ok("plan : de 0 a 25 promotions, portes comptees, dans le hall, point d'arrivee valide");

  const p = planHall(periods(3));
  const blockedAtSpawn = resolveMove(p.spawn, 0, 0, p);
  near(blockedAtSpawn.x, p.spawn.x);
  const o = p.obstacles[0];
  assert.ok(!(p.spawn.x > o.minX - PLAYER_RADIUS && p.spawn.x < o.maxX + PLAYER_RADIUS && p.spawn.z > o.minZ - PLAYER_RADIUS && p.spawn.z < o.maxZ + PLAYER_RADIUS));
  ok("plan : le point d'arrivee n'est pas dans le tableau");
}

{
  const f = moveVector(1, 0, 0, 3, 1);
  near(f.dx, 0); near(f.dz, -3);
  const s = moveVector(0, 1, 0, 3, 1);
  near(s.dx, 3); near(s.dz, 0);
  const left = moveVector(1, 0, Math.PI / 2, 3, 1);
  near(left.dx, -3); near(left.dz, 0, 1e-9);
  const right = moveVector(0, 1, Math.PI / 2, 3, 1);
  near(right.dx, 0, 1e-9); near(right.dz, -3);
  const diag = moveVector(1, 1, 0, 3, 1);
  near(Math.hypot(diag.dx, diag.dz), 3);
  assert.deepEqual(moveVector(0, 0, 1.2, 3, 1), { dx: 0, dz: 0 });
  ok("deplacement : avant, cote, apres rotation, diagonale non accelere, immobile");
}

{
  const p = planHall(periods(3));
  const start = { x: 0, z: p.bounds.minZ + PLAYER_RADIUS + 0.05 };
  const wall = resolveMove(start, 0, -1, p);
  near(wall.z, start.z);
  const slide = resolveMove(start, 0.5, -1, p);
  near(slide.x, 0.5); near(slide.z, start.z);
  const free = resolveMove({ x: 0, z: p.depth / 2 - 2 }, 0.3, -0.3, p);
  near(free.x, 0.3); near(free.z, p.depth / 2 - 2.3);
  const o = p.obstacles[0];
  const before = { x: 0, z: o.maxZ + PLAYER_RADIUS + 0.05 };
  const hit = resolveMove(before, 0, -1, p);
  near(hit.z, before.z);
  const around = resolveMove(before, 0, -0.01, p);
  near(around.z, before.z - 0.01);
  ok("collisions : mur bloque, glissement le long du mur, deplacement libre, tableau bloque");

  let pos = { ...p.spawn };
  for (let i = 0; i < 4000; i++) {
    const m = moveVector(1, 0.4, i * 0.01, 3.2, 1 / 60);
    pos = resolveMove(pos, m.dx, m.dz, p);
    assert.ok(pos.x >= p.bounds.minX && pos.x <= p.bounds.maxX && pos.z >= p.bounds.minZ && pos.z <= p.bounds.maxZ);
    assert.ok(!(pos.x > o.minX - PLAYER_RADIUS + 1e-9 && pos.x < o.maxX + PLAYER_RADIUS - 1e-9 && pos.z > o.minZ - PLAYER_RADIUS + 1e-9 && pos.z < o.maxZ + PLAYER_RADIUS - 1e-9));
  }
  ok("collisions : 4000 pas en spirale sans jamais sortir du hall ni entrer dans le tableau");
}

{
  const ctx = new Proxy({}, {
    get: (t, k) => (k === "measureText" ? (s) => ({ width: String(s).length * 10 }) : k in t ? t[k] : () => {}),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  const { buildHall } = await import("../src/museum/hall.js");

  for (const n of [0, 1, 9]) {
    const plan = planHall(periods(n));
    const { group, doors } = buildHall(plan);
    group.updateMatrixWorld(true);
    assert.equal(doors.length, n);
    doors.forEach((door, i) => {
      assert.equal(door.userData.period, plan.doors[i].period);
      const dir = new THREE.Vector3();
      door.getWorldDirection(dir);
      near(dir.x, plan.doors[i].normal[0], 1e-9);
      near(dir.z, plan.doors[i].normal[1], 1e-9);
      const inward = new THREE.Vector3(-door.position.x, 0, -door.position.z);
      assert.ok(dir.dot(inward) > 0);
    });
  }
  ok("hall : portes construites dans l'ordre, orientees vers l'interieur, pour 0, 1 et 9 promotions");

  const plan = planHall(periods(2));
  const { group } = buildHall(plan);
  group.updateMatrixWorld(true);
  const walls = group.children.filter((c) => c.isMesh && c.geometry.type === "PlaneGeometry" && Math.abs(c.position.y - WALL_H / 2) < 1e-9);
  assert.equal(walls.length, 4);
  walls.forEach((w) => {
    const dir = new THREE.Vector3();
    w.getWorldDirection(dir);
    assert.ok(dir.dot(new THREE.Vector3(-w.position.x, 0, -w.position.z)) > 0);
  });
  const up = new THREE.Vector3();
  group.children[0].getWorldDirection(up);
  near(up.y, 1);
  const down = new THREE.Vector3();
  group.children[1].children[0].getWorldDirection(down);
  near(down.y, -1);
  ok("hall : quatre murs tournes vers l'interieur, sol vers le haut, plafond vers le bas");

  const names = ["2025-2026", "2026-2027"];
  const found = [];
  group.traverse((o) => { if (o.userData && o.userData.period) found.push(o.userData.period); });
  assert.deepEqual(found, names);
  ok("hall : chaque porte porte le nom exact de sa promotion");
}

console.log(`\nTous les tests passent (${checks} verifications).`);
