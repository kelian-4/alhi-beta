#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BACK_GAP, DEPTH_RATIO, MAX_TILT, PROMO_DEPTH_RATIO, SHELF_DEPTH_MARGIN, planShelf3d } from "../src/lib/shelf3d-plan.mjs";

const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (message) => {
  checks++;
  console.log(`  OK  ${message}`);
};
const near = (a, b, tolerance = 1e-6) => assert.ok(Math.abs(a - b) <= tolerance, `${a} != ${b}`);

const room = { w: 1355, h: 670 };
const unit = 7.4;
const makeRows = (count, perRow, promoEvery = 9) =>
  Array.from({ length: count }, (_, r) => {
    const top = 120 + r * 150;
    let x = 160;
    const items = [];
    for (let i = 0; i < perRow; i++) {
      const w = unit * (3 + ((i * 7 + r) % 5));
      const h = unit * (12 + ((i * 5 + r * 3) % 6));
      const promo = i % promoEvery === 4;
      const bookH = promo ? unit * 17 : h;
      items.push({ type: promo ? "promo" : "filler", rect: { x, y: top + 126 - bookH, w: promo ? unit * 7 : w, h: bookH }, period: promo ? `20${20 + r}-20${21 + r}` : undefined, variant: promo ? i % 4 : undefined, color: promo ? undefined : "#5a2a1e", band: i % 3 === 0 });
      x += (promo ? unit * 7 : w) + 1.5;
    }
    return { plank: { x: 150, y: top + 126, w: x - 140, h: 12 }, items };
  });
const rows = makeRows(3, 60);
const frame = { x: 140, y: 100, w: 1100, h: 470 };
const plan = planShelf3d({ room, frame, rows, unit });

{
  const flat = rows.flatMap((r) => r.items);
  assert.equal(plan.books.length, flat.length);
  plan.books.forEach((book, i) => {
    const rect = flat[i].rect;
    near(book.x, Math.round((rect.x + rect.w / 2 - room.w / 2) * 1000) / 1000, 1e-3);
    near(book.y, Math.round((room.h / 2 - (rect.y + rect.h / 2)) * 1000) / 1000, 1e-3);
    near(book.w, rect.w, 1e-3);
    near(book.h, rect.h, 1e-3);
  });
  ok("repère : chaque livre est au même endroit que son bouton dans la page (x, y, largeur, hauteur)");
}

{
  const promos = plan.books.filter((b) => b.kind === "promo");
  assert.ok(promos.length >= 15);
  for (const b of promos) {
    near(b.z + b.d / 2, 0, 1e-3);
    assert.equal(b.tilt, 0, "un livre de promotion ne penche jamais (son bouton doit rester dessus)");
    near(b.d, b.h * PROMO_DEPTH_RATIO, 1e-2);
    assert.ok(b.period && /^\d{4}-\d{4}$/.test(b.period));
  }
  const fillers = plan.books.filter((b) => b.kind === "filler");
  assert.ok(fillers.some((b) => b.tilt !== 0) && fillers.some((b) => b.z + b.d / 2 < -0.01), "les autres livres penchent et sortent d'une épaisseur variable");
  for (const b of fillers) {
    assert.ok(Math.abs(b.tilt) <= 0.03, `inclinaison ${b.tilt} rad : plus de 1,7 degrés, un livre ne tient pas comme ça`);
    assert.ok(Math.abs(b.tilt) <= MAX_TILT + 1e-9);
    assert.ok(b.z + b.d / 2 <= 1e-9, "un livre dépasse devant le plan de la page");
    assert.ok(b.z + b.d / 2 >= -unit * 0.5 - 1e-9, "un livre est trop enfoncé");
    assert.ok(b.d >= b.h * (DEPTH_RATIO - 0.08) && b.d <= b.h * (DEPTH_RATIO + 0.08) + 1e-9, "épaisseur de livre irréaliste");
  }
  ok("livres : ceux des promotions sont droits et alignés sur le plan de la page ; les autres penchent peu, sortent peu, avec une épaisseur plausible");
}

{
  const maxH = Math.max(...rows.flatMap((r) => r.items.map((i) => i.rect.h)));
  near(plan.shelfDepth, Math.round(maxH * PROMO_DEPTH_RATIO * (1 + SHELF_DEPTH_MARGIN) * 1000) / 1000, 1e-2);
  for (const b of plan.books) assert.ok(b.d <= plan.shelfDepth * 0.96 + 1e-9 && b.z - b.d / 2 >= -plan.shelfDepth - 1e-9, "un livre sort de l'étagère par l'arrière");
  assert.ok(plan.backZ < Math.min(...plan.books.map((b) => b.z - b.d / 2)), "le fond est derrière tous les livres");
  near(plan.backZ, -(plan.shelfDepth + unit * BACK_GAP), 1e-2);
  assert.equal(plan.planks.length, rows.length);
  plan.planks.forEach((plank, i) => {
    near(plank.d, plan.shelfDepth, 1e-2);
    assert.ok(plank.z + plank.d / 2 <= 1e-6);
    const own = plan.books.filter((b) => b.row === i);
    assert.ok(own.every((b) => b.x - b.w / 2 >= plank.x - plank.w / 2 - 1e-6 && b.x + b.w / 2 <= plank.x + plank.w / 2 + 1e-6), `des livres dépassent la planche ${i}`);
    assert.ok(own.every((b) => b.y - b.h / 2 >= plank.y + plank.h / 2 - 1e-3), "un livre est sous sa planche");
  });
  assert.ok(plan.frame.d > plan.shelfDepth && plan.frame.z + plan.frame.d / 2 <= 1e-6);
  ok("profondeur : l'étagère est plus profonde que le plus grand livre, le fond est derrière tous les livres, chaque planche porte ses livres");
}

{
  const again = planShelf3d({ room, frame, rows, unit });
  assert.deepEqual(again, plan);
  assert.deepEqual(JSON.parse(JSON.stringify(plan)), plan);
  assert.ok(new Set(plan.books.map((b) => b.seed)).size > plan.books.length * 0.9, "graines trop semblables : tous les livres auraient le même cuir");
  const other = planShelf3d({ room, frame, rows: makeRows(3, 60, 7), unit });
  assert.notDeepEqual(other.books.map((b) => b.tilt), plan.books.map((b) => b.tilt));
  const tilts = new Set(plan.books.filter((b) => b.kind === "filler").map((b) => b.tilt));
  assert.ok(tilts.size > 20, "les inclinaisons doivent varier");
  ok("déterminisme : même étagère, même rendu ; les graines et les inclinaisons varient d'un livre à l'autre");
}

{
  const css = fs.readFileSync(path.join(PROJECT, "src", "styles", "book.css"), "utf8");
  const rule = (selector) => css.split("}").find((block) => block.trim().startsWith(`${selector} {`)) ?? "";
  assert.ok(/pointer-events:\s*none/.test(rule(".lib-gl")), "la couche 3D ne doit pas intercepter les clics");
  const hit = rule('.library[data-gl="on"] .book-spine:not(.fly-face)');
  assert.ok(/background:\s*none/.test(hit) && !/pointer-events/.test(hit) && !/display:\s*none/.test(hit) && !/visibility/.test(hit), "les boutons des livres restent cliquables, seulement invisibles");
  assert.ok(/:not\(\.fly-face\)/.test(css), "le livre qui vole garde son aspect");
  assert.ok(!/\.book-spine[^{]*\{[^}]*pointer-events:\s*none/.test(css));
  for (const sel of [".lib-case", ".lib-books", ".lib-plank", ".lib-filler"]) assert.ok(/background:\s*none/.test(rule(`.library[data-gl="on"] ${sel}`)), `${sel} : fond retiré quand la 3D est active`);
  ok("CSS : la 3D est une couche sans clic ; les boutons des livres restent en place, invisibles ; le livre qui vole garde son aspect");
}

{
  const book = fs.readFileSync(path.join(PROJECT, "src", "scripts", "book.js"), "utf8");
  const gl = fs.readFileSync(path.join(PROJECT, "src", "scripts", "shelf3d.js"), "utf8");
  assert.ok(!/from\s+["']three/.test(book) && /import\(["']\.\/shelf3d\.js["']\)/.test(book), "three se charge à la demande, jamais avec la page");
  assert.ok(/requestIdleCallback/.test(book) && /\.catch\(/.test(book), "chargement différé et tolérant aux erreurs");
  assert.ok(/getContext\(["']webgl2["']\)/.test(gl) && /return null/.test(gl), "repli sans WebGL");
  for (const name of ["shelf:taken", "shelf:returned"]) assert.ok(book.includes(name) && gl.includes(name), `événement ${name} des deux côtés`);
  assert.ok(/prefers-reduced-motion/.test(gl), "le mouvement de parallaxe respecte les animations réduites");
  assert.ok(/dataset\.mode !== "shelf"/.test(gl), "aucun rendu quand l'étagère n'est pas affichée");
  assert.ok(/library\.dataset\.gl = "on"/.test(gl));
  assert.ok(!/localStorage|sessionStorage/.test(gl));
  ok("chargement : three en import dynamique et différé, repli sans WebGL, événements d'étagère des deux côtés, pas de rendu hors de l'étagère, animations réduites respectées");
}

console.log(`\nTous les tests passent (${checks} groupes de vérifications).`);
