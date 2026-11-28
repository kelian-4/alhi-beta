#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as P from "../src/lib/library3d-plan.mjs";

const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (message) => {
  checks++;
  console.log(`  OK  ${message}`);
};
const near = (a, b, tolerance = 1e-6) => assert.ok(Math.abs(a - b) <= tolerance, `${a} != ${b}`);

const periods = ["2023-2024", "2024-2025", "2025-2026", "2026-2027"];
const plan = P.planLibrary(periods);
const rows = P.rowGeometry();
const innerWidth = P.CASE.width - 2 * P.CASE.side;

{
  assert.equal(rows.length, P.CASE.rows);
  rows.forEach((row, i) => {
    assert.ok(row.height > 0.3 && row.height < 0.6, `hauteur d'étagère ${row.height}`);
    if (i > 0) near(row.floor - rows[i - 1].floor, rows[i - 1].height + P.CASE.plank, 1e-3);
  });
  const top = rows.at(-1);
  assert.ok(top.floor + top.height <= P.CASE.height - P.CASE.top + 1e-3, "la dernière étagère dépasse le haut du meuble");
  assert.ok(rows[0].floor >= P.CASE.base - 1e-9);
  ok("meuble : cinq étagères régulières, entre le socle et la corniche");
}

{
  assert.deepEqual(plan.rows.map((r) => r.index), rows.map((r) => r.index));
  for (const row of plan.rows) {
    assert.ok(row.books.length >= 60, `étagère ${row.index} presque vide : ${row.books.length} livres`);
    const ordered = [...row.books].sort((a, b) => a.x - b.x);
    ordered.forEach((b, i) => {
      assert.ok(b.x - b.w / 2 >= -innerWidth / 2 - 1e-6 && b.x + b.w / 2 <= innerWidth / 2 + 1e-6, "un livre sort du meuble par le côté");
      assert.ok(b.h <= row.height * 0.95 + 1e-9 && b.h >= row.height * 0.5, `hauteur de livre ${b.h}`);
      assert.ok(b.h * Math.cos(b.tilt) + b.w * Math.sin(Math.abs(b.tilt)) <= row.height, "un livre penché touche la planche du dessus");
      assert.ok(b.d <= P.CASE.depth - 0.06 + 1e-9 && b.d >= 0.15, `profondeur de livre ${b.d}`);
      assert.ok(P.FRONT_Z - b.d / 2 + b.pull - b.d / 2 >= -P.CASE.depth, "un livre traverse le fond");
      assert.ok(P.FRONT_Z + b.pull <= P.FRONT_Z + 0.02 + 1e-9, "un livre dépasse trop de l'étagère");
      assert.ok(Math.abs(b.tilt) <= 0.45);
      if (i > 0) {
        const previous = ordered[i - 1];
        const lean = Math.abs(previous.tilt) > 0.05 || Math.abs(b.tilt) > 0.05;
        if (!lean) assert.ok(previous.x + previous.w / 2 <= b.x - b.w / 2 + 1e-3, `deux livres se chevauchent (étagère ${row.index})`);
      }
    });
    assert.ok(row.books.some((b) => Math.abs(b.tilt) > 0.15) || row.index > 0, "des livres penchés");
    assert.ok(new Set(row.books.map((b) => b.color)).size >= 6, "pas assez de couleurs de reliure");
  }
  const leaning = plan.rows.flatMap((r) => r.books).filter((b) => Math.abs(b.tilt) > 0.15);
  assert.ok(leaning.length >= 3, "quelques livres doivent pencher");
  const seeds = plan.rows.flatMap((r) => r.books).map((b) => b.seed);
  assert.ok(new Set(seeds).size > seeds.length * 0.95, "reliures trop semblables");
  assert.ok(P.PALETTE.every((c) => /^#[0-9a-f]{6}$/.test(c)));
  ok("livres : des dizaines par étagère, dans le meuble, sans chevauchement, hauteurs et profondeurs plausibles, quelques livres penchés, reliures variées");
}

{
  assert.equal(plan.promos.length, periods.length);
  const row = rows[P.PROMO_ROW];
  const xs = plan.promos.map((p) => p.x);
  near(xs.reduce((a, b) => a + b, 0), 0, 1e-3);
  plan.promos.forEach((p, i) => {
    assert.equal(p.period, periods[i]);
    assert.equal(p.floor, row.floor);
    assert.ok(p.h <= row.height - 0.02 && p.d <= P.CASE.depth - 0.06 && p.w === P.PROMO.thickness);
    if (i > 0) near(p.x - plan.promos[i - 1].x, P.PROMO.thickness + P.PROMO.gap, 1e-3);
    for (const b of plan.rows[P.PROMO_ROW].books) {
      const gap = Math.max(b.x - b.w / 2 - (p.x + p.w / 2), p.x - p.w / 2 - (b.x + b.w / 2));
      assert.ok(gap >= 0.005, `un livre ordinaire touche le livre ${p.period}`);
    }
  });
  const many = P.planLibrary(Array.from({ length: 12 }, (_, i) => `20${20 + i}-20${21 + i}`));
  assert.equal(many.promos.length, 12);
  const edge = many.promos.at(-1);
  assert.ok(edge.x + edge.w / 2 <= innerWidth / 2, "douze promotions tiennent sur l'étagère");
  assert.equal(P.planLibrary([]).promos.length, 0);
  assert.equal(P.planLibrary(["2025-2026"]).promos[0].x, 0);
  ok("livres de promotion : centrés sur l'étagère du milieu, espacés régulièrement, plus grands, sans toucher les autres, jusqu'à douze promotions");
}

{
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const norm = (a) => a.map((v) => v / Math.hypot(...a));
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const project = (view, aspect, p) => {
    const f = norm(sub(view.target, view.position));
    const r = norm(cross(f, [0, 1, 0]));
    const u = cross(r, f);
    const d = sub(p, view.position);
    const t = Math.tan((view.fov * Math.PI) / 360);
    const z = dot(d, f);
    return [dot(d, r) / (z * t * aspect), dot(d, u) / (z * t), z];
  };
  for (const aspect of [16 / 9, 16 / 10, 4 / 3]) {
    const view = P.viewFor(aspect);
    const inside = (p, name) => {
      const [x, y, z] = project(view, aspect, p);
      assert.ok(z > 0 && Math.abs(x) <= 1 && Math.abs(y) <= 1, `${name} hors champ à ${aspect.toFixed(2)} : ${x.toFixed(2)}, ${y.toFixed(2)}`);
    };
    inside([-P.CASE.width / 2 - 0.1, 0, 0], "pied gauche du meuble");
    inside([P.CASE.width / 2 + 0.1, 0, 0], "pied droit du meuble");
    inside([P.CASE.width / 2 + 0.1, P.CASE.height + 0.1, 0], "haut du meuble");
    inside([0, P.TABLE.top, P.TABLE.z + P.TABLE.depth / 2], "bord de la table");
    inside([-P.TABLE.width / 2, P.TABLE.top, P.TABLE.z], "coin de la table");
    for (const promo of plan.promos) inside([promo.x, promo.floor + promo.h / 2, 0], `livre ${promo.period}`);
  }
  for (const aspect of [1, 9 / 16]) {
    const view = P.viewFor(aspect);
    const [x] = project(view, aspect, [P.CASE.width / 2, 1.3, 0]);
    assert.ok(Math.abs(x) <= 1, `le meuble déborde sur un écran étroit (${aspect})`);
  }
  const wide = P.viewFor(16 / 9);
  const narrow = P.viewFor(9 / 16);
  assert.ok(narrow.position[2] > wide.position[2], "la caméra recule sur un écran étroit");
  assert.deepEqual(P.viewFor(16 / 9), P.viewFor(16 / 9));
  ok("caméra : meuble, livres de promotion et table dans le champ pour les écrans larges, la caméra recule sur un écran étroit");
}

{
  const B = P.lyingBasis();
  const det = B[0][0] * (B[1][1] * B[2][2] - B[1][2] * B[2][1]) - B[0][1] * (B[1][0] * B[2][2] - B[1][2] * B[2][0]) + B[0][2] * (B[1][0] * B[2][1] - B[1][1] * B[2][0]);
  near(det, 1);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) near(B[0][i] * B[0][j] + B[1][i] * B[1][j] + B[2][i] * B[2][j], i === j ? 1 : 0);
  assert.deepEqual(P.applyBasis(B, [1, 0, 0]), [0, 1, 0], "la couverture avant doit être dessus");
  assert.deepEqual(P.applyBasis(B, [0, 0, 1]), [-1, 0, 0], "le dos doit être à gauche");
  assert.deepEqual(P.applyBasis(B, [0, 1, 0]), [0, 0, -1], "le haut de la couverture doit être loin du lecteur");
  ok("pose à plat : rotation propre, couverture dessus, dos à gauche, haut de la couverture loin du lecteur (texte lisible)");
}

{
  for (const promo of plan.promos) {
    const f = P.flightPoints(promo);
    const c = P.standingCenter(promo);
    assert.deepEqual(f.start, c);
    assert.ok(f.pulled[2] - f.start[2] >= 0.2 && f.pulled[2] - f.start[2] <= 0.25, "le livre sort de l'étagère d'une longueur de main");
    assert.ok(f.start[2] + promo.d / 2 <= P.FRONT_Z + 1e-9);
    near(f.end[0], P.TABLE.x);
    near(f.end[1], P.TABLE.top + P.PROMO.thickness / 2 + 0.002, 1e-6);
    assert.deepEqual([f.curve[0], f.curve[2]], [f.lifted, f.above]);
    P.catmull(f.curve, 0).forEach((v, k) => near(v, f.lifted[k], 1e-9));
    P.catmull(f.curve, 1).forEach((v, k) => near(v, f.above[k], 1e-9));
    P.catmull(f.curve, 0.5).forEach((v, k) => near(v, f.mid[k], 1e-9));
    near(f.above[0], f.end[0]);
    near(f.above[2], f.end[2]);
    let previousZ = -Infinity;
    for (let i = 0; i <= 200; i++) {
      const [x, y, z] = P.catmull(f.curve, i / 200);
      assert.ok(z >= f.lifted[2] - 1e-6, "le livre revient vers l'étagère pendant le vol");
      assert.ok(z >= previousZ - 1e-6, "le trajet recule");
      previousZ = z;
      const overTable = Math.abs(x - P.TABLE.x) < P.TABLE.width / 2 + 0.2 && Math.abs(z - P.TABLE.z) < P.TABLE.depth / 2 + 0.2;
      if (overTable) assert.ok(y >= P.TABLE.top + 0.1, `le livre passe dans la table (${y.toFixed(2)})`);
      assert.ok(y > 0.4 && y < P.CASE.height + 0.5, "le livre sort de la pièce");
    }
    const lyingHalf = { x: promo.d / 2, z: promo.h / 2 };
    const openedLeft = P.TABLE.x - promo.d - lyingHalf.x;
    assert.ok(f.end[0] + lyingHalf.x <= P.TABLE.x + P.TABLE.width / 2 && f.end[0] - lyingHalf.x - promo.d >= P.TABLE.x - P.TABLE.width / 2, "le livre ouvert déborde de la table");
    assert.ok(f.end[2] + lyingHalf.z <= P.TABLE.z + P.TABLE.depth / 2 && f.end[2] - lyingHalf.z >= P.TABLE.z - P.TABLE.depth / 2);
    const open = { x0: f.end[0] - lyingHalf.x - promo.d, x1: f.end[0] + lyingHalf.x, z0: f.end[2] - lyingHalf.z, z1: f.end[2] + lyingHalf.z };
    const lamp = { x0: P.LAMP.x - 0.12, x1: P.LAMP.x + 0.12, z0: P.LAMP.z - 0.12, z1: P.LAMP.z + 0.12 };
    assert.ok(open.x1 < lamp.x0 || open.x0 > lamp.x1 || open.z1 < lamp.z0 || open.z0 > lamp.z1, "le livre ouvert touche la lampe");
    assert.ok(openedLeft > -10);
  }
  ok("trajet : le livre sort de l'étagère, monte, passe au-dessus de la table sans la traverser, descend à la verticale sur la table, ouvert il tient sur la table sans toucher la lampe");
}

{
  const total = P.TIMES.pull + P.TIMES.lift + P.TIMES.flight + P.TIMES.land + 0.22 + 0.12 + P.TIMES.open;
  assert.ok(total >= 3.5 && total <= 6, `durée totale ${total} s`);
  for (const [name, value] of Object.entries(P.TIMES)) assert.ok(value >= 0.25 && value <= 2, `${name} : ${value} s`);
  assert.ok(P.COVER_OPEN <= -2.6 && P.COVER_OPEN >= -Math.PI, "la couverture s'ouvre presque à plat");
  assert.ok(P.HOVER_PULL > 0 && P.HOVER_PULL <= 0.05);
  assert.ok(P.TABLE.top > 0.65 && P.TABLE.top < 0.85, "hauteur de table");
  assert.ok(P.TABLE.width > P.PROMO.depth * 3 && P.TABLE.depth > P.PROMO.height * 2);
  ok("animation : durées de 0,3 à 2 s, environ cinq secondes en tout, couverture ouverte presque à plat, survol discret");
}

{
  assert.deepEqual(P.planLibrary(periods), plan);
  assert.deepEqual(JSON.parse(JSON.stringify(plan)), plan);
  ok("déterminisme : la même étagère à chaque chargement");
}

{
  const book = fs.readFileSync(path.join(PROJECT, "src", "scripts", "book.js"), "utf8");
  const gl = fs.readFileSync(path.join(PROJECT, "src", "scripts", "library3d.js"), "utf8");
  const css = fs.readFileSync(path.join(PROJECT, "src", "styles", "book.css"), "utf8");
  assert.ok(!/from\s+["']three/.test(book) && /import\(["']\.\/library3d\.js["']\)/.test(book), "three se charge à la demande");
  assert.ok(/requestIdleCallback/.test(book) && /catch \(error\)/.test(book), "chargement différé et tolérant aux erreurs");
  assert.ok(/if \(gl\) return takeBook3d/.test(book) && /await gl\.putBack\(period\)/.test(book), "prendre et reposer le livre passent par la scène 3D");
  assert.ok(/fly\(tab, period, coverRect\(\)/.test(book) && /if \(!reduceMotion\) await fly/.test(book), "repli sans WebGL conservé");
  assert.ok(/library:pick/.test(book) && /library:pick/.test(gl) && /library:hover/.test(book) && /library:hover/.test(gl), "événements des deux côtés");
  assert.ok(/class = "sr-only"|className = "sr-only"/.test(book) && /Ouvrir le livre/.test(book), "accès au clavier et lecteur d'écran");
  assert.ok(/getContext\("webgl2"\)/.test(gl) && /return null/.test(gl), "repli sans WebGL");
  assert.ok(/shadowMap\.enabled = true/.test(gl) && /castShadow = true/.test(gl) && /ACESFilmicToneMapping/.test(gl));
  assert.ok(/library\.dataset\.gl = "on"/.test(gl) && gl.indexOf("library.dataset.gl") > gl.indexOf("requestAnimationFrame(frame)"), "le mode 3D n'est activé qu'une fois la scène prête");
  assert.ok(/document\.hidden/.test(gl) && /prefers-reduced-motion/.test(gl), "pas de rendu en arrière-plan, animations réduites respectées");
  assert.ok(/gsap\.timeline/.test(gl) && /bounce\.out/.test(gl) && /COVER_OPEN/.test(gl), "animation du livre");
  assert.ok(!/localStorage|sessionStorage/.test(gl));
  const rule = (selector) => css.split("}").find((block) => block.trim().startsWith(`${selector} {`)) ?? "";
  assert.ok(/display:\s*none/.test(rule('.library[data-gl="on"] .lib-room, .library[data-gl="on"] .lib-desk, .library[data-gl="on"] .lib-hint')), "l'étagère simple disparaît quand la 3D est prête");
  assert.ok(/blur/.test(rule('.library[data-gl="on"][data-mode="reading"] .lib-canvas')), "la scène passe au second plan pendant la lecture");
  assert.ok(/z-index:\s*0/.test(rule(".lib-gl-host")) && /\.sr-only/.test(css));
  ok("chargement : three et la scène à la demande, repli complet sans WebGL, accès clavier, événements des deux côtés, scène activée une fois prête, rendu arrêté en arrière-plan, CSS de bascule");
}

{
  const gl = fs.readFileSync(path.join(PROJECT, "src", "scripts", "library3d.js"), "utf8");
  const moduleFunctions = [...gl.matchAll(/^(?:async )?function (\w+)/gm)].map((m) => m[1]);
  assert.ok(moduleFunctions.length >= 5, "les fonctions du module sont bien repérées");
  for (const name of moduleFunctions) {
    assert.ok(!new RegExp(`\\b(?:const|let|var) ${name}\\b`).test(gl), `la variable locale « ${name} » masque la fonction du module et la rend inutilisable avant sa déclaration`);
  }
  assert.ok(/loadWood\(woodUrl\.src\)/.test(gl) && /loadWood\(woodHorizontalUrl\.src\)/.test(gl), "les textures du bois sont chargées par leur adresse (.src), pas par l'objet d'image d'Astro");
  assert.ok(!/loadWood\(wood(?:Horizontal)?Url\)/.test(gl), "aucune texture n'est demandée avec l'objet d'image brut");
  ok("library3d.js : aucune variable locale ne masque une fonction du module, textures du bois chargées par .src");
}

console.log(`\nTous les tests passent (${checks} groupes de vérifications).`);
