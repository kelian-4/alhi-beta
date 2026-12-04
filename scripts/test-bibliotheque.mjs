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
  for (const aspect of [9 / 16, 0.5, 0.6, 0.75]) {
    const view = P.baseViewFor(aspect);
    const inside = (p, name) => {
      const [x, y, z] = project(view, aspect, p);
      assert.ok(z > 0 && Math.abs(x) <= 1 && Math.abs(y) <= 1, `${name} hors champ sur mobile (${aspect}) : ${x.toFixed(2)}, ${y.toFixed(2)}`);
    };
    for (const promo of plan.promos) inside([promo.x, promo.floor + promo.h / 2, 0], `livre ${promo.period}`);
    inside([0, P.TABLE.top, P.TABLE.z + P.TABLE.depth / 2], "bord de la table");
    inside([0, P.TABLE.top, P.TABLE.z], "centre de la table");
    inside([0, 2.0, 0], "quatrième étagère au centre");
    const distance = Math.hypot(view.position[0] - 0, view.position[1] - P.TABLE.top, view.position[2] - P.TABLE.z);
    assert.ok(distance <= 3.6, `la table est trop loin sur mobile (${aspect}) : ${distance.toFixed(2)} m`);
    const tableEdge = project(view, aspect, [P.TABLE.width / 2, P.TABLE.top, P.TABLE.z])[0];
    assert.ok(Math.abs(tableEdge) >= 0.6, `la table paraît minuscule sur mobile (${aspect})`);
  }
  assert.deepEqual(P.baseViewFor(16 / 9), P.viewFor(16 / 9), "grand écran : vue d'ensemble inchangée");
  assert.ok(P.baseViewFor(9 / 16).position[2] < P.viewFor(9 / 16).position[2], "sur mobile la caméra est plus proche que la vue d'ensemble");
  ok("caméra : meuble, livres de promotion et table dans le champ pour les écrans larges ; sur mobile vue recadrée sur les promotions, avec une table proche et grande");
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
    assert.ok(f.start[2] + promo.d / 2 <= P.FRONT_Z + 0.05 + 1e-9, "le livre dépasse de plus de cinq centimètres");
    assert.ok(f.start[2] + promo.d / 2 >= P.FRONT_Z + 0.03, "le livre de promotion doit dépasser de l'étagère");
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
    const half = { x: promo.d / 2, z: promo.h / 2 };
    assert.ok(f.end[0] + half.x <= P.TABLE.x + P.TABLE.width / 2 && f.end[0] - half.x >= P.TABLE.x - P.TABLE.width / 2, "le livre déborde de la table");
    assert.ok(f.end[2] + half.z <= P.TABLE.z + P.TABLE.depth / 2 && f.end[2] - half.z >= P.TABLE.z - P.TABLE.depth / 2);
    const closed = { x0: f.end[0] - half.x, x1: f.end[0] + half.x, z0: f.end[2] - half.z, z1: f.end[2] + half.z };
    const lamp = { x0: P.LAMP.x - 0.12, x1: P.LAMP.x + 0.12, z0: P.LAMP.z - 0.12, z1: P.LAMP.z + 0.12 };
    assert.ok(closed.x1 < lamp.x0 || closed.x0 > lamp.x1 || closed.z1 < lamp.z0 || closed.z0 > lamp.z1, "le livre posé touche la lampe");
  }
  ok("trajet : le livre sort de l'étagère, monte, passe au-dessus de la table sans la traverser, descend à la verticale sur la table, posé il tient sur la table sans toucher la lampe");
}

{
  const total = P.TIMES.pull + P.TIMES.lift + P.TIMES.flight + P.TIMES.land + P.TIMES.zoom;
  assert.ok(total >= 3 && total <= 5, `durée totale ${total} s`);
  for (const [name, value] of Object.entries(P.TIMES)) assert.ok(value >= 0.25 && value <= 2, `${name} : ${value} s`);
  assert.ok(P.TIMES.zoom >= 0.4, "le zoom sur le livre est visible");
  assert.ok(P.HOVER_PULL > 0 && P.HOVER_PULL <= 0.05);
  assert.ok(P.TABLE.top > 0.65 && P.TABLE.top < 0.85, "hauteur de table");
  assert.ok(P.TABLE.width > P.PROMO.depth * 3 && P.TABLE.depth > P.PROMO.height * 2);
  ok("animation : durées de 0,3 à 2 s, environ trois secondes et demie jusqu'au zoom sur le livre, survol discret");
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
  const page = fs.readFileSync(path.join(PROJECT, "src", "pages", "book.astro"), "utf8");
  assert.ok(!/from\s+["']three/.test(book) && /import\(["']\.\/library3d\.js["']\)/.test(book), "three se charge à la demande");
  assert.ok(/catch \(error\)/.test(book) && /library\.dataset\.gl = "off"/.test(book), "échec de la 3D : liste simple des promotions");
  assert.ok(/await gl\.take\(period\)/.test(book) && /await gl\.putBack\(period\)/.test(book), "prendre et reposer le livre passent par la scène 3D");
  assert.ok(/gl\.reading\(\)/.test(book) && /stage\.style\.width/.test(book) && /setBookVisible\(period, false\)/.test(book) && /setBookVisible\(period, true\)/.test(book), "le livre à feuilleter prend la place du livre 3D");
  assert.ok(/flipNext\(\)/.test(book) && /function openCover/.test(book), "la couverture s'ouvre toute seule une fois le livre en place");
  assert.ok(/library:pick/.test(book) && /library:pick/.test(gl) && /library:hover/.test(book) && /library:hover/.test(gl), "événements des deux côtés");
  assert.ok(/addEventListener\("focus"/.test(book) && /lib-list/.test(page) && /data-period=\{period\}/.test(page), "accès au clavier et lecteur d'écran par la liste des promotions");
  assert.ok(/getContext\("webgl2"\)/.test(gl) && /return null/.test(gl), "repli sans WebGL");
  const count = (re) => (gl.match(re) || []).length;
  assert.ok(count(/shadowMap\.enabled = tier\.shadows/g) >= 2 && count(/castShadow = tier\.shadows/g) >= 4 && !/shadowMap\.enabled = true/.test(gl) && !/(?:keyLight|lampLight)\.castShadow = true/.test(gl) && /ACESFilmicToneMapping/.test(gl), "ombres selon le niveau de qualité, au démarrage et à la dégradation");
  assert.ok(/library\.dataset\.gl = "on"/.test(gl) && gl.indexOf("library.dataset.gl") > gl.indexOf("requestAnimationFrame(frame)"), "le mode 3D n'est activé qu'une fois la scène prête");
  assert.ok(/document\.hidden/.test(gl) && /prefers-reduced-motion/.test(gl), "pas de rendu en arrière-plan, animations réduites respectées");
  assert.ok(/gsap\.timeline/.test(gl) && /bounce\.out/.test(gl) && /readingLayout/.test(gl), "animation du livre et zoom caméra");
  assert.ok(!/localStorage|sessionStorage/.test(gl));
  for (const [name, source] of [["book.js", book], ["book.css", css], ["book.astro", page]]) {
    assert.ok(!/lib-room|lib-desk|lib-case|lib-table|book-spine|lib-filler|buildShelfRows|restRect|coverRect/.test(source), `${name} garde des restes de l'étagère CSS`);
  }
  assert.ok(!fs.existsSync(path.join(PROJECT, "src", "lib", "shelf.mjs")), "shelf.mjs est supprimé");
  assert.ok(!/blur\(/.test(css) && !/lib-canvas[^}]*filter/.test(css) && !/lib-canvas[^}]*transition/.test(css), "pas de flou ni de filtre sur la scène pendant la lecture");
  const rule = (selector) => css.split("}").find((block) => block.trim().startsWith(`${selector} {`)) ?? "";
  assert.ok(/display:\s*flex/.test(rule('.library[data-gl="off"] .lib-list')), "la liste simple s'affiche quand la 3D est indisponible");
  assert.ok(/clip:\s*rect/.test(rule('.library[data-gl="on"] .lib-list')), "la liste reste accessible aux lecteurs d'écran en mode 3D");
  assert.ok(/z-index:\s*0/.test(rule(".lib-gl-host")) && /\.sr-only/.test(css));
  ok("chargement : three et la scène à la demande, liste simple sans WebGL, plus aucun reste de l'étagère CSS, livre à feuilleter placé sur le livre 3D, ouverture automatique de la couverture, pas de flou");
}

{
  const gl = fs.readFileSync(path.join(PROJECT, "src", "scripts", "library3d.js"), "utf8");
  const book = fs.readFileSync(path.join(PROJECT, "src", "scripts", "book.js"), "utf8");
  const art = fs.readFileSync(path.join(PROJECT, "src", "lib", "cover-art.mjs"), "utf8");
  const component = fs.readFileSync(path.join(PROJECT, "src", "components", "BookPage.astro"), "utf8");
  assert.ok(/import \{[^}]*coverCanvas[^}]*\} from "\.\.\/lib\/cover-art\.mjs"/.test(gl), "le livre 3D dessine sa couverture avec le module partagé");
  assert.ok(/import \{ coverImage \} from "\.\.\/lib\/cover-art\.mjs"/.test(book) && /coverImage\(/.test(book), "le livre à feuilleter utilise la même couverture");
  assert.ok(!/function coverCanvas/.test(gl) && !/function coverCanvas/.test(book), "une seule définition de la couverture");
  assert.ok(!/book-cover-logo|book-cover-frame|book-cover-title/.test(component), "plus de seconde couverture dessinée en HTML");
  const w = Number(art.match(/export function coverCanvas[\s\S]*?const w = (\d+);/)[1]);
  const h = Number(art.match(/export function coverCanvas[\s\S]*?const h = (\d+);/)[1]);
  assert.ok(Math.abs(w / h - 440 / 600) < 0.002, `la couverture ${w}×${h} doit avoir les proportions des pages (440×600)`);
  assert.ok(/try \{\s*source = coverImage\(/.test(book) && /catch \{/.test(book) && /if \(!source\)/.test(book), "sans canvas, le livre s'ouvre quand même avec une couverture en texte");
  assert.ok(/minWidth: 150/.test(book) && !/minWidth: 260/.test(book), "pages assez petites pour la double page sur téléphone");
  ok("couverture : un seul dessin partagé par le livre 3D et le livre à feuilleter, aux proportions des pages ; double page possible sur téléphone");
}

{
  const Q = await import("../src/lib/quality.mjs");
  const { TIERS, pickTier, lowerTier, createFrameMonitor } = Q;
  const strong = { deviceMemory: 8, cores: 8, shortSide: 1000 };
  assert.equal(pickTier(strong).name, "haute");
  assert.equal(pickTier({ override: "basse", ...strong }).name, "basse");
  assert.equal(pickTier({ override: "n'importe quoi", ...strong }).name, "haute", "un niveau inconnu est ignoré");
  assert.equal(pickTier({ ...strong, deviceMemory: 2 }).name, "basse");
  assert.equal(pickTier({ ...strong, deviceMemory: 4 }).name, "moyenne");
  assert.equal(pickTier({ ...strong, cores: 2 }).name, "basse");
  assert.equal(pickTier({ ...strong, cores: 4 }).name, "moyenne");
  assert.equal(pickTier({ ...strong, coarse: true }).name, "moyenne", "un écran tactile n'atteint jamais le niveau haut");
  assert.equal(pickTier({ ...strong, shortSide: 390 }).name, "moyenne", "un petit écran n'atteint jamais le niveau haut");
  assert.equal(pickTier({ ...strong, saveData: true }).name, "basse", "économie de données : niveau bas");
  assert.equal(pickTier({ coarse: true, shortSide: 390 }).name, "moyenne", "informations absentes : niveau prudent sur téléphone");
  const order = [TIERS.basse, TIERS.moyenne, TIERS.haute];
  for (let i = 1; i < order.length; i++) {
    assert.ok(order[i].pixelRatio > order[i - 1].pixelRatio && order[i].anisotropy > order[i - 1].anisotropy && order[i].shadowSize > order[i - 1].shadowSize && order[i].spots > order[i - 1].spots);
  }
  assert.ok(TIERS.basse.shadows === false && TIERS.basse.dust === false && TIERS.basse.antialias === false && TIERS.basse.pixelRatio === 1 && TIERS.basse.minFrameMs >= 30, "le niveau bas coupe tout le superflu");
  assert.ok(TIERS.haute.shadows && TIERS.haute.antialias && TIERS.haute.pixelRatio >= 2, "le niveau haut garde toute la qualité");
  assert.equal(lowerTier(TIERS.haute).name, "moyenne");
  assert.equal(lowerTier(TIERS.moyenne).name, "basse");
  assert.equal(lowerTier(TIERS.basse).name, "basse");

  const feed = (monitor, frames, ms) => frames.map(() => monitor.push(ms));
  const slow = createFrameMonitor();
  assert.ok(feed(slow, Array(60).fill(0), 500).every((v) => v === false), "les 60 premières images sont ignorées");
  const slowResults = feed(slow, Array(90).fill(0), 40);
  assert.ok(slowResults.slice(0, 89).every((v) => v === false) && slowResults[89] === true, "une machine lente est détectée à la 90e image mesurée");
  assert.equal(slow.push(40), false, "la décision n'est prise qu'une fois");
  const fast = createFrameMonitor();
  feed(fast, Array(60).fill(0), 16);
  assert.ok(feed(fast, Array(200).fill(0), 16).every((v) => v === false), "une machine fluide n'est jamais dégradée");
  const spike = createFrameMonitor();
  feed(spike, Array(60).fill(0), 10);
  const outcomes = [spike.push(5000), ...Array(89).fill(0).map(() => spike.push(10))];
  assert.equal(outcomes[89], false, "une seule image très lente (onglet en pause) ne déclenche pas la dégradation");

  const gl = fs.readFileSync(path.join(PROJECT, "src", "scripts", "library3d.js"), "utf8");
  const museum = fs.readFileSync(path.join(PROJECT, "src", "museum", "scene", "Museum.ts"), "utf8");
  assert.ok(/currentTier\(\)/.test(gl) && /monitor\.push\(/.test(gl) && /lowerTier\(tier\)/.test(gl) && /function degrade/.test(gl), "le Book choisit son niveau et se dégrade seul");
  assert.ok(/currentTier\(\)/.test(museum) && /monitor\.push\(/.test(museum) && /lowerTier\(this\.tier\)/.test(museum), "le musée choisit son niveau et se dégrade seul");
  assert.ok(/tier\.minFrameMs/.test(gl) && /tier\.pixelRatio/.test(gl) && /tier\.dust/.test(gl), "le Book applique cadence, résolution et poussière du niveau");
  ok("qualité : niveau choisi selon mémoire, cœurs, écran tactile, petit écran et économie de données, jamais haut sur téléphone, dégradation automatique d'une machine lente, aucune sur une machine fluide ni sur une seule image lente");
}

{
  const THREE = await import("three");
  const G = await import("../src/lib/book-geometry.mjs");
  const key = (v) => v.map((n) => Math.round(n)).join(",");
  const faceNormals = (geometry, group) => {
    const index = geometry.getIndex().array;
    const normal = geometry.getAttribute("normal");
    const found = new Set();
    for (let i = group.start; i < group.start + group.count; i += 6) {
      const v = index[i];
      found.add(key([normal.getX(v), normal.getY(v), normal.getZ(v)]));
    }
    return found;
  };
  const full = G.createBookGeometry(false);
  assert.equal(full.groups.length, 4);
  assert.deepEqual(full.groups.map((g) => g.materialIndex), [0, 1, 2, 3]);
  assert.equal(full.groups.reduce((n, g) => n + g.count, 0), 36);
  full.groups.reduce((end, g) => { assert.equal(g.start, end, "groupes contigus"); return g.start + g.count; }, 0);
  assert.deepEqual([...faceNormals(full, full.groups[0])].sort(), ["-1,0,0", "1,0,0"], "couvertures");
  assert.deepEqual([...faceNormals(full, full.groups[1])].sort(), ["0,0,-1", "0,1,0"], "tranches du haut et de devant");
  assert.deepEqual([...faceNormals(full, full.groups[2])], ["0,-1,0"], "dessous");
  assert.deepEqual([...faceNormals(full, full.groups[3])], ["0,0,1"], "dos du livre");
  const count = full.getAttribute("position").count;
  assert.ok(Array.from(full.getIndex().array).every((v) => v < count) && full.getIndex().count === 36);
  const simple = G.createBookGeometry(true);
  assert.equal(simple.groups.length, 2);
  assert.deepEqual(simple.groups.map((g) => g.materialIndex), [0, 1]);
  assert.equal(simple.groups.reduce((n, g) => n + g.count, 0), 36);
  assert.deepEqual([...faceNormals(simple, simple.groups[1])], ["0,0,1"], "le dos reste visible en basse qualité");
  assert.equal(faceNormals(simple, simple.groups[0]).size, 5);
  assert.ok(simple instanceof THREE.BufferGeometry);
  assert.equal(G.bookGroupKey({ color: "#123456", band: true }, true), "#123456");
  assert.equal(G.bookGroupKey({ color: "#123456", band: true }, false), "#123456|true");
  assert.notEqual(G.bookGroupKey({ color: "#123456", band: true }, false), G.bookGroupKey({ color: "#123456", band: false }, false));
  const lowGroups = new Set(plan.rows.flatMap((r) => r.books).map((b) => G.bookGroupKey(b, true))).size;
  const highGroups = new Set(plan.rows.flatMap((r) => r.books).map((b) => G.bookGroupKey(b, false))).size;
  assert.ok(lowGroups < highGroups && lowGroups <= 14, `${lowGroups} groupes en basse qualité contre ${highGroups}`);
  ok(`livres allégés : faces correctement réparties (couvertures, tranches, dessous, dos), 2 matériaux au lieu de 4 en basse qualité, ${lowGroups} groupes de dessin au lieu de ${highGroups}`);
}

{
  const gl = fs.readFileSync(path.join(PROJECT, "src", "scripts", "library3d.js"), "utf8");
  assert.ok(!/PCFSoftShadowMap/.test(gl) && /PCFShadowMap/.test(gl), "type d'ombre supprimé de three");
  assert.ok(!/RoomEnvironment|PMREMGenerator/.test(gl), "plus de calcul d'environnement de pièce au démarrage");
  assert.ok(/InstancedMesh/.test(gl) && !/caseGroup\.add\(mesh\)\s*;\s*\}\s*\}/.test(gl), "les livres de l'étagère sont regroupés par matériau");
  assert.ok(/shadowMap\.autoUpdate = false/.test(gl) && /shadowMap\.needsUpdate = true/.test(gl), "ombres recalculées seulement quand quelque chose bouge");
  const drawCalls = new Set(plan.rows.flatMap((r) => r.books).map((b) => `${b.color}|${b.band}|${b.seed % 2}`)).size;
  const total = plan.rows.reduce((n, r) => n + r.books.length, 0);
  assert.ok(drawCalls <= 60 && total >= 350, `${total} livres en ${drawCalls} groupes`);
  ok(`performance : ${total} livres en ${drawCalls} groupes, ombres figées au repos, plus d'environnement de pièce, plus d'avertissement three`);
}

{
  const book = fs.readFileSync(path.join(PROJECT, "src", "scripts", "book.js"), "utf8");
  const page = fs.readFileSync(path.join(PROJECT, "src", "pages", "book.astro"), "utf8");
  const wanted = [...book.matchAll(/getElementById\("([^"]+)"\)/g)].map((m) => m[1]);
  assert.ok(wanted.length >= 7, "les éléments cherchés par book.js sont bien repérés");
  assert.ok(!/search|recherch/i.test(book.replace(/URLSearchParams|location\.search/g, "")) && !/book-search|book-results|Rechercher/.test(page), "le champ de recherche de nom est retiré du livre");
  for (const id of wanted) {
    assert.ok(new RegExp(`\\bid="${id}"`).test(page), `book.js cherche l'élément #${id}, absent de book.astro : le script planterait au démarrage`);
  }
  const queried = [...book.matchAll(/document\.querySelector(?:All)?\("([^"]+)"\)/g)].map((m) => m[1]);
  for (const selector of queried) {
    const cls = selector.match(/^\.([\w-]+)$/);
    if (cls && !/stf__|book-page|person|toc-link/.test(selector)) assert.ok(new RegExp(`class="[^"]*\\b${cls[1]}\\b`).test(page), `book.js cherche .${cls[1]}, absent de book.astro`);
  }
  ok("book.js : chaque élément cherché par identifiant existe dans la page");
}

{
  for (const row of plan.rows) {
    const ordered = [...row.books].sort((a, b) => a.x - b.x);
    const extent = (b) => b.w * Math.cos(b.tilt) + b.h * Math.sin(Math.abs(b.tilt));
    const vertical = (b) => b.h * Math.cos(b.tilt) + b.w * Math.sin(Math.abs(b.tilt));
    ordered.forEach((b, i) => {
      if (i > 0) {
        const previous = ordered[i - 1];
        assert.ok(previous.x + extent(previous) / 2 <= b.x - extent(b) / 2 + 1e-3, `deux livres se traversent (étagère ${row.index}, x = ${b.x})`);
      }
      assert.ok(b.y - vertical(b) / 2 >= row.floor - 1e-3, "un livre penché s'enfonce dans la planche");
      assert.ok(b.y + vertical(b) / 2 <= row.floor + row.height + 1e-3, "un livre penché touche la planche du dessus");
      assert.ok(b.x - extent(b) / 2 >= -innerWidth / 2 - 1e-3 && b.x + extent(b) / 2 <= innerWidth / 2 + 1e-3, "un livre penché sort du meuble");
    });
  }
  const leaning = plan.rows.flatMap((r) => r.books).filter((b) => Math.abs(b.tilt) > 0.15);
  assert.ok(leaning.length >= 3, "il doit rester des livres penchés");
  ok("livres : même penchés, aucun ne traverse son voisin, la planche ou le côté du meuble");
}

{
  const row = rows[P.PROMO_ROW];
  const neighbours = plan.rows[P.PROMO_ROW].books;
  const tallest = Math.max(...neighbours.map((b) => b.h));
  const thickest = Math.max(...neighbours.map((b) => b.w));
  for (const promo of plan.promos) {
    assert.ok(promo.h > tallest, `le livre ${promo.period} doit dépasser en hauteur ses voisins`);
    assert.ok(promo.w > thickest * 1.1, `le livre ${promo.period} doit être plus épais que ses voisins`);
    assert.ok(promo.h <= row.height - 0.02);
    const nearest = Math.min(...neighbours.map((b) => Math.min(Math.abs(b.x - promo.x))));
    assert.ok(nearest >= 0.05, `le livre ${promo.period} est collé à ses voisins`);
  }
  assert.ok(Math.abs(P.PROMO.depth / P.PROMO.height - 440 / 600) < 0.002, "le livre posé a les proportions des pages du livre à feuilleter");
  assert.ok(P.PROMO.out >= 0.03, "les livres de promotion avancent hors de l'étagère");
  ok("livres de promotion : plus hauts et plus épais que tous leurs voisins, sortis de l'étagère, dégagés autour, mêmes proportions que les pages du livre");
}

{
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const norm = (a) => a.map((v) => v / Math.hypot(...a));
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const sizes = [[1355, 670], [1920, 1080], [1366, 768], [1024, 768], [768, 1024], [820, 1180], [390, 760], [360, 640], [412, 915], [320, 568], [280, 600]];
  for (const [w, h] of sizes) {
    const layout = P.readingLayout(w, h);
    const f = norm(sub(layout.target, layout.position));
    const r = norm(cross(f, layout.up));
    const u = cross(r, f);
    const t = Math.tan((layout.fov * Math.PI) / 360);
    const aspect = w / h;
    const screen = (p) => {
      const d = sub(p, layout.position);
      const z = dot(d, f);
      return [(0.5 + dot(d, r) / (z * t * aspect) / 2) * w, (0.5 - dot(d, u) / (z * t) / 2) * h];
    };
    const [cx, , cz] = P.lyingCenter();
    const top = P.lyingCenter()[1] + P.PROMO.thickness / 2;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => screen([cx + (sx * P.PROMO.depth) / 2, top, cz + (sz * P.PROMO.height) / 2]));
    const xs = corners.map((c) => c[0]);
    const ys = corners.map((c) => c[1]);
    const label = `${w}×${h}`;
    near(Math.min(...xs), (0.5 - layout.cover.w / 2) * w, 0.6);
    near(Math.max(...xs), (0.5 + layout.cover.w / 2) * w, 0.6);
    near(Math.min(...ys), (layout.cover.cy - layout.cover.h / 2) * h, 0.6);
    near(Math.max(...ys), (layout.cover.cy + layout.cover.h / 2) * h, 0.6);
    assert.deepEqual(layout.up, [0, 0, -1]);
    near(layout.position[0], layout.target[0], 1e-9);
    assert.ok(layout.position[1] > layout.target[1], "la caméra de lecture regarde d'en haut");
    const stageLeft = (0.5 - layout.stageWidth / 2) * w;
    const stageRight = (0.5 + layout.stageWidth / 2) * w;
    assert.ok(stageLeft >= 0.02 * w - 1e-6 && stageRight <= 0.98 * w + 1e-6, `le livre déborde de l'écran à ${label}`);
    assert.ok(layout.cover.cy * h - (layout.cover.h * h) / 2 >= 0.16 * h, `le livre touche la barre du haut à ${label}`);
    assert.ok(layout.cover.cy * h + (layout.cover.h * h) / 2 <= 0.9 * h, `le livre touche les commandes du bas à ${label}`);
    if (layout.landscape) {
      assert.ok(layout.cover.w * w >= 150 - 1e-6, `page trop étroite pour le livre à ${label}`);
      near(layout.stageWidth, layout.cover.w * 2, 1e-3);
    } else {
      near(layout.stageWidth, layout.cover.w, 1e-3);
    }
  }
  assert.equal(P.readingLayout(1355, 670).landscape, true, "grand écran : double page");
  assert.equal(P.readingLayout(390, 760).landscape, true, "téléphone : double page, comme sur grand écran");
  assert.equal(P.readingLayout(320, 568).landscape, true, "petit téléphone : double page");
  assert.equal(P.readingLayout(280, 600).landscape, false, "écran minuscule : page simple faute de place");
  assert.ok(P.readingLayout(1355, 670).cover.h >= 0.7, "le livre remplit l'écran");
  ok("lecture : la caméra regarde le livre d'en haut et le livre à feuilleter se superpose exactement au livre 3D, du téléphone au grand écran, sans toucher les barres");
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
