#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadCourseEntries, safeLink } from "../src/lib/data.mjs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";
import { buildSync } from "esbuild";
import { BRAND_PAINTINGS, CONTRIBUTORS_FILE, FRESCO_CAPACITY, LECTERN_PAGE, LECTERNS, OUTSIDE_FILE, buildArtPool, buildHallCatalog, buildMuseumCatalog, buildPeriodCatalog, fitBox, FRAME_BOX, WALL_COLORS } from "../src/lib/museum-data.mjs";
import { filiereLabelEn } from "../src/lib/labels.mjs";
import { chunkEvenly } from "../src/museum/rooms/chunk.ts";
import { BENCH_POOL, CEILING_POOL, CENTER_POOL, CHAIR_POOL, CORNER_POOL, DECOR, EDGE_POOL, SEAT_POOL, TABLE_POOL, WALL_POOL } from "../src/museum/data/decor.ts";
import { layoutPage, wrapWords } from "../src/museum/artworks/pageLayout.ts";
import { LECTERN_RADIUS, LECTERN_SPACING, planLecterns } from "../src/museum/rooms/lecternPlan.ts";
import { EXTERIOR_ID, EXTERIOR_MARGIN, HALL_MIN_DEPTH, HALL_MIN_WIDTH, LIBRARY_ID, doorSpacing, hallSpawn, planHall } from "../src/museum/rooms/hallPlan.ts";
import { hashString } from "../src/museum/utils/random.ts";
import { VIEW_DROP_MS, VIEW_INTERVAL_MS, VIEW_KEEP_MS, extraWanted, isSeen, levelFor, wantsImages } from "../src/museum/rooms/viewPolicy.ts";
import { COURSES_PER_CASE, COURSE_ROW, EGG_COUNT, LIBRARY_DOOR_HALF, LIBRARY_DOOR_HEIGHT, LIBRARY_HEIGHT, LIBRARY_LENGTH, LIBRARY_WALL, LIBRARY_WIDTH, READING_HEIGHT, READING_LENGTH, READING_WIDTH, TABLE_SIZE, caseFootprint, orderCourses, planBookSlots, planLibrary, planReadingRoom } from "../src/museum/rooms/libraryPlan.ts";
import { LIBRARY_EGGS } from "../src/museum/data/libraryEggs.ts";
import { CASE, planCaseRows, rowGeometry } from "../src/lib/shelf-books.mjs";
import { GRASS_Y, GROUND_RADIUS, LANDING_DEPTH, NEAR_FIELD, PLAZA_Y, SCHOOL_NAME, STEP_COUNT, STEP_DEPTH, STEP_RISE, itemRects, planOutside } from "../src/museum/rooms/outsidePlan.ts";
import { PROMOTION_CAP, STATUE_CAP, TEMPLATES, artShadows, artSpansOf, createDecorMemory, doorPoint, pathways, doorClearances, overlaps, planDecor, planRoomDecor, limitDecor, planRoomDecorDetailed, rectOf, visitorZone } from "../src/museum/rooms/decorPlan.ts";
import { FLOOR_TONES, TRIM_COLORS, roomStyle, tintWall } from "../src/museum/data/roomStyle.ts";
import { planRooms } from "../src/museum/rooms/roomPlans.ts";
import { allocateArt, allocateCatalogArt, supplyFor } from "../src/museum/rooms/artAllocator.ts";
import { shiftBranch } from "../src/museum/rooms/branchPlan.ts";
import { OUTSIDE, sunAngle } from "../src/museum/data/outside.ts";
import { initialsOf } from "../src/museum/utils/initials.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(HERE, "..");
let checks = 0;
const ok = (label) => { checks++; console.log(`  OK  ${label}`); };
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const write = (file, content) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};
const jpeg = (w, h) => sharp({ create: { width: w, height: h, channels: 3, background: "#888" } }).jpeg().toBuffer();

globalThis.location = new URL("http://localhost/alhi-beta/museum");
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.window = globalThis;
const canvasContext = new Proxy({}, {
  get: (t, k) => (k === "measureText" ? (text) => ({ width: String(text).length * 10 }) : k in t ? t[k] : () => ({ addColorStop() {} })),
  set: (t, k, v) => { t[k] = v; return true; },
});
globalThis.document = {
  documentElement: { lang: "", style: {} },
  createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => canvasContext, addEventListener() {} }),
  addEventListener() {},
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
};
const CACHE = path.join(PROJECT, "node_modules", ".cache", "museum-tests");
const load = (entry) => {
  const out = path.join(CACHE, path.basename(entry).replace(/\.ts$/, ".mjs"));
  buildSync({ entryPoints: [path.join(PROJECT, entry)], bundle: true, format: "esm", platform: "node", outfile: out, external: ["three", "gsap", "three/addons/*"], logLevel: "silent" });
  return import(pathToFileURL(out).href + `?t=${Date.now()}`);
};

console.log("Test du musee\n");

{
  const p = fitBox("portrait", { width: 3000, height: 4000 });
  near(p.width / p.height, 0.75, 0.002);
  assert.ok(p.width <= FRAME_BOX.portrait.width && p.height <= FRAME_BOX.portrait.height);
  const l = fitBox("portrait", { width: 4000, height: 3000 });
  near(l.width, FRAME_BOX.portrait.width);
  near(l.width / l.height, 4 / 3, 0.002);
  const tall = fitBox("portrait", { width: 100, height: 1000 });
  near(tall.height, FRAME_BOX.portrait.height);
  assert.ok(tall.width < 0.06);
  assert.deepEqual(fitBox("portrait", null), fitBox("portrait", { width: 0, height: 10 }));
  near(fitBox("portrait", null).width / fitBox("portrait", null).height, 0.75, 0.002);
  const g = fitBox("group", { width: 600, height: 400 });
  near(g.width, 1.5);
  near(g.height, 1);
  const wide = fitBox("group", { width: 4000, height: 1000 });
  near(wide.width, 1.5);
  ok("cadres : ratio de la photo respecte, borne a la boite, repli 3:4 sans dimensions");

  assert.equal(filiereLabelEn("Prepa_Business_1"), "Prepa Business · 1st year");
  assert.equal(filiereLabelEn("Prepa_Ingenieur_2"), "Prepa Ingenieur · 2nd year");
  assert.equal(filiereLabelEn("Prepa_Business"), "Prepa Business");
  ok("libelles anglais des filieres");
}

{
  assert.equal(initialsOf("Marie Fotso"), "MF");
  assert.equal(initialsOf("ange jenny willy binouma assounana"), "AA");
  assert.equal(initialsOf("Awa"), "A");
  assert.equal(initialsOf("  "), "");
  assert.equal(initialsOf("éric Bah"), "ÉB");
  assert.equal(initialsOf("Léa-Rose Ndiaye"), "LN");
  ok("initiales : prenom + dernier mot, un seul mot, vide, accents, noms longs");

  for (let n = 0; n <= 60; n++) {
    for (const size of [1, 4, 6, 9]) {
      const items = Array.from({ length: n }, (_, i) => i);
      const chunks = chunkEvenly(items, size);
      assert.deepEqual(chunks.flat(), items);
      assert.equal(chunks.length, Math.ceil(n / size));
      assert.ok(chunks.every((c) => c.length >= 1 && c.length <= size));
      const lengths = chunks.map((c) => c.length);
      if (lengths.length) assert.ok(Math.max(...lengths) - Math.min(...lengths) <= 1);
    }
  }
  assert.deepEqual(chunkEvenly([1, 2, 3, 4, 5, 6, 7], 6).map((c) => c.length), [4, 3]);
  assert.deepEqual(chunkEvenly(Array.from({ length: 13 }, (_, i) => i), 6).map((c) => c.length), [5, 4, 4]);
  ok("salles : personne perdue ni dupliquee, ordre conserve, parts egales a 1 pres, jamais plus de 6 (n de 0 a 60)");
}

{
  const catalog = await buildMuseumCatalog({ root: path.join(PROJECT, "fixtures"), base: "/alhi-beta" });
  assert.deepEqual(catalog.periods.map((p) => p.id), ["2023-2024", "2024-2025"]);
  for (const period of catalog.periods) {
    const ids = period.artworks.map((a) => a.id);
    assert.equal(new Set(ids).size, ids.length);
    const sectionIds = new Set(period.sections.map((s) => s.id));
    assert.equal(sectionIds.size, period.sections.length);
    assert.ok(period.artworks.every((a) => sectionIds.has(a.section)));
    assert.ok(period.sections.every((s) => period.artworks.some((a) => a.section === s.id)));
    assert.ok(period.artworks.filter((a) => a.image).every((a) => a.image.startsWith("/alhi-beta/data/")));
    assert.ok(period.sections.every((s) => WALL_COLORS.includes(s.wall)));
    assert.deepEqual(JSON.parse(JSON.stringify(period)), period);
  }
  ok("donnees de test : promotions, ids uniques, sections coherentes, adresses de photos, JSON sans perte");
}

{
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "museum-"));
  const period = "2099-2100";
  const dir = path.join(root, period);
  const biz = path.join(dir, "photo", "Prepa_Business_1");
  const rotated = await sharp({ create: { width: 300, height: 400, channels: 3, background: "#555" } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
  assert.equal((await sharp(rotated).metadata()).orientation, 6);

  write(path.join(biz, "Léa_Zola.jpg"), await jpeg(400, 300));
  write(path.join(biz, "Emile_Paul.jpg"), rotated);
  write(path.join(biz, "Abel_Jo.jpg"), "ceci n'est pas une image");
  write(path.join(biz, "photo_group.png"), await sharp({ create: { width: 600, height: 400, channels: 3, background: "#222" } }).png().toBuffer());
  fs.mkdirSync(path.join(dir, "photo", "Vide"), { recursive: true });
  write(path.join(dir, "sheet_etudiant.json"), JSON.stringify([
    { Nom: "Zola", Prenom: "Léa", Filiere: "Prepa_Business_1", Description: "Une description.", ID: "Léa_Zola" },
    { Nom: "Émile", Prenom: "Paul", Filiere: "Prepa_Business_1", ID: "Emile_Paul" },
    { Nom: "Abel", Prenom: "Jo", Filiere: "Prepa_Business_1", ID: "Abel_Jo" },
    { Nom: "Mba", Prenom: "Ann", Filiere: "Prepa_Business_1", ID: "Mba_Ann" },
    { Nom: "Emile", Prenom: "Zed", Filiere: "Prepa_Business_1", ID: "Emile_Zed" },
    { Nom: "Solo", Prenom: "Han" },
    { Nom: "", Prenom: "", Filiere: "Prepa_Business_1", ID: "Vide_Vide" },
  ]));
  write(path.join(dir, "sheet_admin.json"), JSON.stringify([
    { Nom: "Ndiaye", Prenom: "Awa", Poste: "Directrice académique", Description: "Fondatrice." },
    { Nom: "Bah", Prenom: "Ali", Poste: "Comptable" },
  ]));

  const result = await buildPeriodCatalog(period, { root, base: "/b" });
  const names = result.artworks.map((a) => a.texts.fr.title);
  assert.deepEqual(result.sections.map((s) => s.id), ["filiere:Filiere non renseignee", "filiere:Prepa_Business_1", "direction"]);
  assert.equal(result.sections[1].name.fr, "Prepa Business · 1ère année");
  assert.equal(result.sections[1].name.en, "Prepa Business · 1st year");
  assert.equal(result.sections[2].name.en, "Administration");
  assert.ok(!result.sections.some((s) => s.id.includes("Vide")));
  ok("promotion : sections par filiere (dossier vide ignore), direction en dernier, libelles francais et anglais");

  const biz1 = result.artworks.filter((a) => a.section === "filiere:Prepa_Business_1");
  assert.deepEqual(biz1.map((a) => a.texts.fr.title), ["Photo de groupe", "Jo Abel", "Paul Émile", "Zed Emile", "Ann Mba", "Léa Zola"]);
  assert.equal(biz1[0].texts.en.title, "Group photo");
  assert.equal(biz1[0].texts.fr.author, "Prepa Business · 1ère année");
  assert.equal(biz1[0].texts.en.author, "Prepa Business · 1st year");
  assert.ok(!names.includes(" ") && !names.includes(""));
  ok("promotion : photo de groupe d'abord, puis ordre alphabetique sans tenir compte des accents, ligne vide ignoree");

  const by = (title) => result.artworks.find((a) => a.texts.fr.title === title);
  const zola = by("Léa Zola");
  assert.equal(zola.image, "/b/data/" + encodeURI(path.join(period, "photo", "Prepa_Business_1", "Léa_Zola.jpg")));
  assert.ok(zola.image.includes("%C3%A9"));
  near(zola.width / zola.height, 4 / 3, 0.003);
  near(zola.width, FRAME_BOX.portrait.width);
  assert.equal(zola.texts.fr.description, "Une description.");
  assert.equal(zola.texts.en.description, "Une description.");
  const emile = by("Paul Émile");
  near(emile.width / emile.height, 4 / 3, 0.003);
  assert.ok(!("description" in emile.texts.fr));
  const abel = by("Jo Abel");
  near(abel.width / abel.height, 0.75, 0.003);
  assert.ok(abel.image.endsWith("Abel_Jo.jpg"));
  const group = biz1[0];
  near(group.width, 1.5);
  near(group.height, 1);
  ok("cadres : adresse encodee (accents), ratio reel, photo pivotee par EXIF redressee, fichier corrompu sans erreur, description absente omise");

  const placeholder = sharp(path.join(PROJECT, "assets", "placeholder.png")).metadata();
  const pm = await placeholder;
  const expected = fitBox("portrait", { width: pm.width, height: pm.height });
  const mba = by("Ann Mba");
  assert.equal(mba.image, "/b/data/placeholder.png");
  assert.equal(mba.width, expected.width);
  assert.equal(mba.height, expected.height);
  const solo = by("Han Solo");
  assert.equal(solo.image, "/b/data/placeholder.png");
  assert.equal(solo.id, `${period}/filiere:Filiere non renseignee/sans-id-0`);
  ok("photo manquante : placeholder.png a sa vraie taille, personne sans ID et sans filiere gardee");

  const direction = result.artworks.filter((a) => a.section === "direction");
  assert.deepEqual(direction.map((a) => a.texts.fr.title), ["Ali Bah", "Awa Ndiaye"]);
  assert.ok(direction.every((a) => !("image" in a)));
  assert.equal(direction[1].texts.fr.author, "Directrice académique");
  assert.equal(direction[1].texts.en.author, "Directrice académique");
  assert.deepEqual({ w: direction[0].width, h: direction[0].height }, { w: fitBox("portrait", null).width, h: fitBox("portrait", null).height });
  ok("direction : sans image, poste en sous-titre dans les deux langues, ordre alphabetique");

  const ids = result.artworks.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
  ok("ids uniques et JSON sans perte (aucune valeur indefinie)");

  const empty = path.join(root, "2098-2099");
  fs.mkdirSync(empty, { recursive: true });
  const none = await buildPeriodCatalog("2098-2099", { root, base: "" });
  assert.deepEqual({ s: none.sections, a: none.artworks }, { s: [], a: [] });
  const all = await buildMuseumCatalog({ root, base: "" });
  assert.deepEqual(all.periods.map((p) => p.id), ["2098-2099", "2099-2100"]);
  ok("promotion vide : aucune salle, aucune erreur ; promotions listees dans l'ordre");
  fs.rmSync(root, { recursive: true, force: true });
}
const settings = (await load("src/museum/data/settings.ts")).settings;
const { horizontalExtent } = await load("src/museum/artworks/createArtwork.ts");
const { centerHeightFor, fitToWall } = await load("src/museum/rooms/layout.ts");
const { planFloor } = await load("src/museum/rooms/floorPlan.ts");
const layoutOptions = { ...settings.rooms, ...settings.artworks };
const doorWidth = settings.rooms.door.width;
const footprint = (a) => {
  const e = horizontalExtent(a);
  return e.left + e.right;
};
const hallData = await buildHallCatalog({ base: "/b" });
const artPool = await buildArtPool({ base: "/b" });
const supplyOf = (periodId, sections, artworks, pool = artPool) => supplyFor(periodId, allocateCatalogArt(pool, [{ id: periodId, sections, artworks }], settings.visit.perRoom));
const hallInput = (n, extra = {}) => ({
  doors: Array.from({ length: n }, (_, i) => ({ id: `promo:${i}`, label: `${2025 + i}` })),
  paintings: hallData.paintings,
  library: { id: LIBRARY_ID, label: "Bibliotheque" },
  fresco: hallData.fresco,
  lecterns: hallData.lecterns,
  footprint,
  extent: horizontalExtent,
  centerHeight: (a) => centerHeightFor(a, layoutOptions),
  minGap: layoutOptions.minGap,
  barrierDistance: settings.barriers.distance,
  doorWidth,
  ...extra,
});
const DOOR_COUNTS = [0, 1, 2, 3, 6, 7, 12, 30];
const contextOf = (hall) => ({
  bounds: hall.bounds,
  openings: hall.openings,
  artWalls: hall.layout.artWalls,
  barrierDistance: settings.barriers.distance,
  doorWidth,
});

{
  const spacing = doorSpacing(doorWidth);
  for (const n of DOOR_COUNTS) {
    const hall = planHall(hallInput(n));
    const doors = hall.openings.filter((o) => o.wall === "nord");
    assert.equal(doors.length, n);
    assert.ok(doors.every((o) => o.leaf === true && !o.glass));
    assert.equal(new Set(hall.openings.map((o) => o.id)).size, hall.openings.length);
    doors.forEach((o, i) => i > 0 && near(o.offset - doors[i - 1].offset, spacing));
    if (n > 0) near(doors[0].offset, -doors.at(-1).offset);
    const exterior = hall.openings.filter((o) => o.id === EXTERIOR_ID);
    assert.equal(exterior.length, 1);
    assert.deepEqual({ wall: exterior[0].wall, offset: exterior[0].offset, glass: exterior[0].glass, leaf: exterior[0].leaf }, { wall: "sud", offset: 0, glass: true, leaf: undefined });
    const width = hall.bounds.east - hall.bounds.west;
    const depth = hall.bounds.south - hall.bounds.north;
    assert.ok(width >= HALL_MIN_WIDTH && depth >= HALL_MIN_DEPTH);
    assert.ok(doors.every((o) => Math.abs(o.offset) + doorWidth / 2 < width / 2 - 0.5), `n=${n}: porte trop pres d'un angle`);
    assert.deepEqual(Object.keys(hall.labels), [...doors.map((o) => o.id), LIBRARY_ID]);
    const library = hall.openings.filter((o) => o.id === LIBRARY_ID);
    assert.equal(library.length, 1);
    assert.deepEqual({ wall: library[0].wall, offset: library[0].offset, glass: library[0].glass, leaf: library[0].leaf }, { wall: "ovest", offset: 0, glass: undefined, leaf: undefined });
    assert.equal(hall.library, true);
    assert.equal(hall.openings.filter((o) => o.wall === "ovest").length, 1);
    near(hall.bounds.west, -hall.bounds.east);
    near(hall.layout.width, width);
    near(hall.layout.depth, depth);
    assert.equal(hall.outside, true);
  }
  ok("hall : une porte au nord par promotion, espacees sur la vraie largeur de porte, une porte vitree au sud, ids uniques, hall qui s'agrandit (0 a 30 promotions)");

  const hall = planHall(hallInput(3));
  const width = hall.bounds.east - hall.bounds.west;
  const depth = hall.bounds.south - hall.bounds.north;
  const span = (p) => {
    const e = horizontalExtent(p.artwork);
    return [p.position - e.left, p.position + e.right];
  };
  const on = (wall) => hall.layout.placed.filter((p) => p.wall === wall);
  const gap = doorWidth + 2 * EXTERIOR_MARGIN;
  for (const p of on("sud")) {
    const [a, b] = span(p);
    assert.ok(b <= -gap / 2 + 1e-9 || a >= gap / 2 - 1e-9, "tableau devant la porte vitree");
    assert.ok(a >= -width / 2 && b <= width / 2, "tableau hors du mur sud");
  }
  assert.equal(on("nord").length, 0);
  assert.equal(on("sud").length, hallData.paintings.length);
  assert.deepEqual(on("sud").map((p) => p.artwork.id).sort(), hallData.paintings.map((p) => p.id).sort());
  assert.equal(hallData.mural, undefined, "le grand tableau a ete remplace par le couloir de la bibliotheque");
  assert.deepEqual(on("ovest"), [], "rien n'est accroche sur le mur de la bibliotheque");
  assert.deepEqual(on("est").map((p) => p.artwork.id), [hallData.fresco.id]);
  for (const wall of ["est"]) {
    const [a, b] = span(on(wall)[0]);
    near((a + b) / 2, 0, 1e-6);
    assert.ok(a >= -depth / 2 && b <= depth / 2, `${wall}: hors du mur`);
  }
  const sorted = on("sud").sort((x, y) => x.position - y.position);
  sorted.forEach((p, i) => {
    if (i === 0) return;
    const gapBetween = span(p)[0] - span(sorted[i - 1])[1];
    assert.ok(gapBetween >= layoutOptions.minGap - 1e-9 || gapBetween >= gap - 1e-9, `tableaux trop proches (${gapBetween.toFixed(2)})`);
  });
  assert.deepEqual([...hall.layout.artWalls].sort(), ["est", "sud"]);
  assert.ok(hall.layout.placed.every((p) => p.centerHeight > 0 && p.centerHeight < layoutOptions.height));
  assert.ok(width < 40 && depth < 20, `hall demesure : ${width} x ${depth}`);
  ok("hall : tableaux de chaque cote de la porte vitree, grande image a gauche, fresque a droite, centrees et dans les murs, aucun tableau sur le mur des portes");

  const noArt = planHall(hallInput(2, { paintings: [], fresco: undefined, lecterns: [] }));
  assert.deepEqual({ p: noArt.layout.placed, w: noArt.layout.artWalls, l: noArt.lecterns }, { p: [], w: [], l: [] });
  assert.equal(planHall(hallInput(0)).openings.filter((o) => o.wall === "nord").length, 0);
  assert.deepEqual(planHall(hallInput(4)), planHall(hallInput(4)));
  assert.deepEqual(JSON.parse(JSON.stringify(hall)), hall);
  const spawn = hallSpawn(hall);
  assert.deepEqual({ x: spawn.x, lookX: spawn.lookX, lookZ: spawn.lookZ }, { x: 0, lookX: 0, lookZ: hall.bounds.north });
  assert.ok(spawn.z < hall.bounds.south && spawn.z > hall.bounds.north);
  ok("hall : sans tableaux ni pupitres, sans portes, deterministe, JSON sans perte, arrivee face aux portes");
}

{
  for (const n of DOOR_COUNTS) {
    const hall = planHall(hallInput(n));
    const context = contextOf(hall);
    const zone = visitorZone(context);
    const clear = doorClearances(context);
    const lecternRects = hall.lecterns.map((l) => ({ minX: l.x - l.radius, maxX: l.x + l.radius, minZ: l.z - l.radius, maxZ: l.z + l.radius }));
    const count = (model) => hall.decor.filter((i) => i.model === model).length;
    assert.equal(count("vase-vert"), 2, `n=${n}: vases du fond`);
    assert.equal(count("buste-anubis") + count("buste-bastet"), 2);
    assert.equal(count("vase-gris") + count("amphore"), 2);
    assert.equal(count("banc-pierre"), 3);
    assert.equal(count("plante") + count("topiaire"), Math.max(0, n - 1), `n=${n}: plantes`);
    for (const item of hall.decor) {
      const r = rectOf(item);
      assert.ok(DECOR[item.model], `${item.model}: modele inconnu`);
      assert.ok(r.minX >= zone.minX - 1e-9 && r.maxX <= zone.maxX + 1e-9 && r.minZ >= zone.minZ - 1e-9 && r.maxZ <= zone.maxZ + 1e-9, `${item.model}: hors de la zone de visite (n=${n})`);
      assert.ok(!clear.some((c) => overlaps(r, c)), `${item.model} gene une porte (n=${n})`);
      assert.ok(!lecternRects.some((c) => overlaps(r, c)), `${item.model} chevauche un pupitre (n=${n})`);
      const rope = settings.barriers.distance + 0.3;
      const b = hall.bounds;
      if (hall.layout.artWalls.includes("ovest")) assert.ok(r.minX >= b.west + rope, `${item.model}: dans le cordon ouest (n=${n})`);
      if (hall.layout.artWalls.includes("est")) assert.ok(r.maxX <= b.east - rope, `${item.model}: dans le cordon est (n=${n})`);
      if (hall.layout.artWalls.includes("sud")) assert.ok(r.maxZ <= b.south - rope, `${item.model}: dans le cordon sud (n=${n})`);
      assert.ok(r.minZ >= b.north + 0.3 && r.minX >= b.west + 0.3 && r.maxX <= b.east - 0.3 && r.maxZ <= b.south - 0.3, `${item.model}: colle au mur (n=${n})`);
    }
    for (const [i, a] of hall.decor.entries()) {
      for (const b of hall.decor.slice(i + 1)) assert.ok(!overlaps(rectOf(a), rectOf(b), 0.09), `${a.model} contre ${b.model} (n=${n})`);
    }
  }
  ok("decor du hall : vases, bustes, vases, bancs, une plante entre deux portes ; dans la zone de visite, hors des portes, des cordons et des pupitres, sans chevauchement (0 a 30 promotions, vraies mesures)");

  const hall = planHall(hallInput(5));
  const front = (i) => [Math.sin(i.rotY), Math.cos(i.rotY)];
  const toward = (i, x, z) => {
    const v = [x - i.x, z - i.z];
    const len = Math.hypot(...v);
    return (front(i)[0] * v[0] + front(i)[1] * v[1]) / len;
  };
  for (const item of hall.decor.filter((i) => /^(buste|vase-vert|plante|topiaire)/.test(i.model))) {
    assert.ok(toward(item, 0, hall.bounds.south) > 0.8, `${item.model} ne regarde pas vers l'interieur du hall`);
  }
  const benches = hall.decor.filter((i) => i.model === "banc-pierre").sort((a, b) => a.x - b.x);
  assert.equal(benches.length, 3);
  assert.ok(benches.every((b) => toward(b, hall.bounds.east, b.z) > 0.99), "les bancs regardent vers l'est : la fresque, ou l'interieur du hall pour ceux de la porte de la bibliotheque");
  assert.equal(benches.filter((b) => b.x < 0).length, 2);
  const libraryDoor = doorClearances(contextOf(hall)).find((c) => c.minX <= hall.bounds.west + 1e-6 && c.maxX < 0 && c.minZ < 0 && c.maxZ > 0);
  assert.ok(libraryDoor, "la porte de la bibliotheque a sa zone degagee");
  assert.ok(benches.filter((b) => b.x < 0).every((b) => !overlaps(rectOf(b), libraryDoor)), "un banc gene la porte de la bibliotheque");
  assert.ok(benches.filter((b) => b.x < 0).some((b) => b.z < 0) && benches.filter((b) => b.x < 0).some((b) => b.z > 0), "un banc de chaque cote de la porte");
  const plants = hall.decor.filter((i) => /^(plante|topiaire)$/.test(i.model)).sort((a, b) => a.x - b.x);
  assert.deepEqual(plants.map((i) => i.model), ["plante", "topiaire", "plante", "topiaire"]);
  assert.ok(benches.filter((b) => b.x < 0).every((b) => b.x - hall.bounds.west < 1.5) && hall.bounds.east - benches.at(-1).x < 3, "bancs trop loin des murs");
  assert.deepEqual(planHall(hallInput(5)).decor, hall.decor);
  assert.deepEqual(JSON.parse(JSON.stringify(hall.decor)), hall.decor);
  ok("decor du hall : tourne vers l'interieur, un banc face a la fresque et deux de part et d'autre de la porte de la bibliotheque, plantes en alternance, symetrique, deterministe");

  const MODELS_DIR = path.join(PROJECT, "public", "models");
  const wanted = new Set(Object.values(DECOR).map((m) => m.file));
  const present = new Set(fs.readdirSync(MODELS_DIR).filter((f) => f.endsWith(".glb")));
  assert.deepEqual([...present].sort(), [...wanted].sort());
  assert.equal(new Set(Object.values(DECOR).map((m) => m.file)).size, Object.keys(DECOR).length);
  assert.ok(![...present].some((f) => f.startsWith("statue-grecque")));
  assert.ok(CORNER_POOL.every((m) => DECOR[m]) && SEAT_POOL.every((m) => DECOR[m]));
  const license = fs.readFileSync(path.join(MODELS_DIR, "LICENSE.txt"), "utf8");
  assert.ok(/CC0/.test(license));
  let total = 0;
  for (const file of wanted) {
    const bytes = fs.readFileSync(path.join(MODELS_DIR, file));
    total += bytes.length;
    assert.equal(bytes.subarray(0, 4).toString(), "glTF", `${file}: pas un GLB`);
    assert.ok(bytes.length < 200_000, `${file}: trop lourd (${bytes.length})`);
    const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
    assert.ok(!(gltf.nodes ?? []).some((n) => /collider/i.test(n.name ?? "")), `${file}: maillage de collision present`);
    assert.ok((gltf.images ?? []).every((img) => img.mimeType === "image/webp"), `${file}: texture non WebP`);
    assert.ok((gltf.meshes ?? []).length >= 1);
    assert.ok(license.includes(file.replace(".glb", "")), `${file}: absent du fichier de licence`);
  }
  for (const [name, m] of Object.entries(DECOR)) {
    assert.ok(m.height > 0 && m.halfX >= 0.2 && m.halfZ >= 0.05, `${name}: dimensions`);
    assert.ok(!m.plinth || (m.plinth.height > 0 && m.plinth.width / 2 <= Math.max(m.halfX, m.halfZ) + 1e-9), `${name}: socle plus large que l'emprise`);
  }
  assert.ok(total < 5_000_000, `modeles trop lourds : ${total}`);
  assert.ok(Object.keys(DECOR).length >= 40, `pas assez de modeles : ${Object.keys(DECOR).length}`);
  ok("modeles 3D : catalogue et fichiers en correspondance exacte, GLB valides et legers, sans collision, textures WebP, licence CC0, plus aucune statue noire");
}
{
  const area = (w, d, cx, cz) => ({ west: cx - w / 2, east: cx + w / 2, south: cz + d / 2, north: cz - d / 2 });
  const scenarios = [
    { bounds: area(10, 10, 0, -5), openings: [{ id: "sud", wall: "sud", offset: 0 }, { id: "nord", wall: "nord", offset: 0 }], artWalls: ["ovest", "est"], roomy: true },
    { bounds: area(12, 14, 30, -40), openings: [{ id: "sud", wall: "sud", offset: 0 }, { id: "est", wall: "est", offset: 0 }], artWalls: ["nord", "ovest"], roomy: true },
    { bounds: area(20, 10, -12, -30), openings: [{ id: "ovest", wall: "ovest", offset: 0 }, { id: "est", wall: "est", offset: 0 }], artWalls: ["nord", "sud"], roomy: true },
    { bounds: area(6, 6, 0, 0), openings: [{ id: "sud", wall: "sud", offset: 0 }], artWalls: ["nord", "ovest", "est"], roomy: false },
    { bounds: area(10, 10, 5, 5), openings: [{ id: "sud", wall: "sud", offset: 0 }], artWalls: ["nord"], roomy: true },
    { bounds: area(10, 10, 8, -8), openings: [{ id: "nord", wall: "nord", offset: 0 }], artWalls: ["sud"], roomy: true },
    { bounds: area(10, 10, 0, 20), openings: [{ id: "est", wall: "est", offset: 0 }], artWalls: ["ovest"], roomy: true },
    { bounds: area(10, 10, -9, 9), openings: [{ id: "ovest", wall: "ovest", offset: 0 }], artWalls: ["est"], roomy: true },
  ];
  const spansFor = (bounds, walls) => walls.map((wall) => {
    const alongX = wall === "nord" || wall === "sud";
    const lo = alongX ? bounds.west : bounds.north;
    const hi = alongX ? bounds.east : bounds.south;
    const mid = (lo + hi) / 2;
    const half = (hi - lo) * 0.3;
    return { wall, from: mid - half, to: mid + half };
  });
  const wallHeight = settings.rooms.height;
  const kinds = new Set();
  let centerBenches = 0;
  let loungeChairs = 0;
  const forwardOf = (item) => {
    const angle = item.rotY - DECOR[item.model].yaw;
    return { x: Math.sin(angle), z: Math.cos(angle) };
  };
  for (const [index, scenario] of scenarios.entries()) {
    const lecterns = [];
    const obstacles = lecterns.map((l) => ({ minX: l.x - l.radius, maxX: l.x + l.radius, minZ: l.z - l.radius, maxZ: l.z + l.radius }));
    const context = { ...scenario, barrierDistance: settings.barriers.distance, doorWidth, obstacles, wallHeight, artSpans: spansFor(scenario.bounds, scenario.artWalls) };
    const shadows = artShadows(context);
    const paths = pathways(context);
    const deep = doorClearances(context, 4);
    const zone = visitorZone(context);
    const clear = doorClearances(context);
    const focus = { x: (scenario.bounds.west + scenario.bounds.east) / 2, z: scenario.bounds.north };
    for (let seed = 0; seed < 80; seed++) {
      const { items, template } = planRoomDecorDetailed(context, { seed, focus, wallHeight });
      assert.ok(TEMPLATES.includes(template));
      kinds.add(template);
      const floor = items.filter((i) => i.mount === "floor");
      const walls = items.filter((i) => i.mount === "wall");
      const ceiling = items.filter((i) => i.mount === "ceiling");
      assert.equal(new Set(items.map((i) => i.model)).size, items.length, `salle ${index}, graine ${seed}: un modele deux fois dans la salle`);
      if (scenario.roomy) assert.ok(floor.length >= 1, `salle ${index}, graine ${seed}: salle vide`);
      for (const chair of floor.filter((i) => CHAIR_POOL.includes(i.model))) {
        const table = floor.find((o) => TABLE_POOL.includes(o.model) && Math.hypot(o.x - chair.x, o.z - chair.z) <= o.hx + chair.hx + 0.6);
        assert.ok(table, `${chair.model} : une chaise sans table (salle ${index}, graine ${seed})`);
        const f = forwardOf(chair);
        const dx = table.x - chair.x;
        const dz = table.z - chair.z;
        assert.ok((f.x * dx + f.z * dz) / Math.hypot(dx, dz) >= 0.97, `${chair.model} tourne le dos a la table (salle ${index}, graine ${seed})`);
        loungeChairs++;
      }
      for (const seat of floor.filter((i) => BENCH_POOL.includes(i.model))) {
        const r = rectOf(seat);
        const names = ["ovest", "est", "nord", "sud"];
        const gaps = [r.minX - scenario.bounds.west, scenario.bounds.east - r.maxX, r.minZ - scenario.bounds.north, scenario.bounds.south - r.maxZ];
        if (gaps.some((g, k) => g <= 0.55 && !scenario.artWalls.includes(names[k]))) continue;
        const f = forwardOf(seat);
        const faces = context.artSpans.some((span) => {
          const toward = { nord: { x: 0, z: -1 }, sud: { x: 0, z: 1 }, ovest: { x: -1, z: 0 }, est: { x: 1, z: 0 } }[span.wall];
          const mid = (span.from + span.to) / 2;
          const center = span.wall === "nord" || span.wall === "sud" ? seat.x : seat.z;
          return f.x * toward.x + f.z * toward.z >= 0.99 && Math.abs(center - mid) < 0.02;
        });
        assert.ok(faces, `${seat.model} au milieu de la salle ne regarde pas les tableaux, centre sur eux (salle ${index}, graine ${seed})`);
        centerBenches++;
      }
      assert.ok(floor.length <= 8 && walls.length <= 1 && ceiling.length <= 1);
      assert.ok(floor.filter((i) => DECOR[i.model].statue).length <= 1, "deux statues dans la meme salle");
      for (const item of floor) {
        const r = rectOf(item);
        assert.ok(r.minX >= zone.minX - 2e-3 && r.maxX <= zone.maxX + 2e-3 && r.minZ >= zone.minZ - 2e-3 && r.maxZ <= zone.maxZ + 2e-3, `${item.model}: hors zone (salle ${index})`);
        assert.ok(!clear.some((c) => overlaps(r, c)), `${item.model} gene une porte (salle ${index})`);
        assert.ok(!deep.some((c) => overlaps(r, c)), `${item.model} a moins de 4 m d'une porte (salle ${index})`);
        assert.ok(!paths.some((c) => overlaps(r, c)), `${item.model} sur le passage entre deux portes (salle ${index})`);
        assert.ok(!shadows.some((c) => overlaps(r, c)), `${item.model} devant un tableau (salle ${index}, graine ${seed})`);
        for (const span of context.artSpans) {
          const depth = { nord: r.minZ - scenario.bounds.north, sud: scenario.bounds.south - r.maxZ, ovest: r.minX - scenario.bounds.west, est: scenario.bounds.east - r.maxX }[span.wall];
          const [lo, hi] = span.wall === "nord" || span.wall === "sud" ? [r.minX, r.maxX] : [r.minZ, r.maxZ];
          const facing = depth < 3.2 - 1e-9 && hi > span.from - 0.4 && lo < span.to + 0.4;
          assert.ok(!facing, `${item.model} se tient devant les tableaux du mur ${span.wall} (salle ${index}, graine ${seed})`);
        }
        const [A, B] = scenario.openings.map((o) => o.wall);
        if ((A === "nord" && B === "sud") || (A === "sud" && B === "nord")) {
          const cx = (scenario.bounds.west + scenario.bounds.east) / 2;
          assert.ok(Math.abs((r.minX + r.maxX) / 2 - cx) >= doorWidth / 2 + 0.4 + (r.maxX - r.minX) / 2 - 1e-9, `${item.model} barre le passage entre les deux portes (salle ${index})`);
        }
        assert.ok(!obstacles.some((c) => overlaps(r, c)), `${item.model} chevauche le pupitre`);
        const rope = settings.barriers.distance + 0.3;
        const wallGap = { ovest: r.minX - scenario.bounds.west, est: scenario.bounds.east - r.maxX, nord: r.minZ - scenario.bounds.north, sud: scenario.bounds.south - r.maxZ };
        for (const [wall, gap] of Object.entries(wallGap)) {
          assert.ok(gap >= (scenario.artWalls.includes(wall) ? rope : 0.3) - 2e-3, `${item.model}: trop pres du mur ${wall} (salle ${index})`);
        }
        assert.equal(item.elevation, 0);
      }
      for (const [i, a] of floor.entries()) for (const b of floor.slice(i + 1)) assert.ok(!overlaps(rectOf(a), rectOf(b), 0.09), `${a.model} contre ${b.model}`);
      for (const item of walls) {
        const r = rectOf(item);
        const touching = [r.minX - scenario.bounds.west, scenario.bounds.east - r.maxX, r.minZ - scenario.bounds.north, scenario.bounds.south - r.maxZ];
        const wallName = ["ovest", "est", "nord", "sud"][touching.findIndex((g) => Math.abs(g) < 1e-6)];
        assert.ok(wallName, `${item.model}: pas colle a un mur`);
        assert.ok(!scenario.artWalls.includes(wallName), `${item.model}: accroche sur un mur de tableaux (${wallName})`);
        assert.ok(!scenario.openings.some((o) => o.wall === wallName), `${item.model}: accroche sur un mur avec une porte (${wallName})`);
        near(((r.minX + r.maxX) / 2 - (scenario.bounds.west + scenario.bounds.east) / 2) * (wallName === "nord" || wallName === "sud" ? 1 : 0) + ((r.minZ + r.maxZ) / 2 - (scenario.bounds.north + scenario.bounds.south) / 2) * (wallName === "est" || wallName === "ovest" ? 1 : 0), 0, 1e-6);
        assert.ok(!clear.some((c) => overlaps(r, c, 0.6 - 1e-6)), `${item.model} trop pres d'une porte`);
        assert.ok(item.elevation + item.height <= wallHeight - 0.3, `${item.model}: trop haut`);
        assert.ok(WALL_POOL.includes(item.model));
      }
      for (const [i, a] of walls.entries()) for (const b of walls.slice(i + 1)) assert.ok(!overlaps(rectOf(a), rectOf(b), 0.09));
      for (const item of ceiling) {
        near(item.elevation + item.height, wallHeight, 1e-9);
        assert.ok(CEILING_POOL.includes(item.model));
        const r = rectOf(item);
        assert.ok(r.minX >= scenario.bounds.west && r.maxX <= scenario.bounds.east && r.minZ >= scenario.bounds.north && r.maxZ <= scenario.bounds.south);
      }
      if (seed < 5) {
        assert.deepEqual(planRoomDecor(context, { seed, focus, wallHeight }), items);
        assert.deepEqual(JSON.parse(JSON.stringify(items)), items);
      }
    }
  }
  assert.equal(kinds.size, TEMPLATES.length, `compositions utilisees : ${[...kinds].join(", ")}`);
  assert.ok(centerBenches >= 30 && loungeChairs >= 20, `regles de coherence peu exercees : ${centerBenches} bancs, ${loungeChairs} chaises`);
  for (const pool of [CORNER_POOL, SEAT_POOL, CENTER_POOL, EDGE_POOL, WALL_POOL, CEILING_POOL]) assert.ok(pool.every((m) => DECOR[m]));
  assert.ok(WALL_POOL.every((m) => DECOR[m].mount === "wall") && CEILING_POOL.every((m) => DECOR[m].mount === "ceiling"));
  assert.ok([...CORNER_POOL, ...SEAT_POOL, ...CENTER_POOL, ...EDGE_POOL].every((m) => (DECOR[m].mount ?? "floor") === "floor"));
  ok("decor des salles : six compositions, objets au sol dans la zone de visite, hors des portes, des cordons et du pupitre, sans chevauchement ; objets muraux colles a un mur sans tableau et loin des portes ; lustre au plafond ; jamais deux fois le meme modele dans une salle ; deterministe (4 formes de salle x 80 graines)");
}

{
  const area = (w, d, cx, cz) => ({ west: cx - w / 2, east: cx + w / 2, south: cz + d / 2, north: cz - d / 2 });
  const shapes = [
    { bounds: area(10, 10, 0, -5), openings: [{ id: "a", wall: "sud", offset: 0 }, { id: "b", wall: "nord", offset: 0 }], artWalls: ["ovest", "est"] },
    { bounds: area(12, 14, 30, -40), openings: [{ id: "a", wall: "sud", offset: 0 }, { id: "b", wall: "est", offset: 0 }], artWalls: ["nord", "ovest"] },
    { bounds: area(20, 10, -12, -30), openings: [{ id: "a", wall: "ovest", offset: 0 }, { id: "b", wall: "est", offset: 0 }], artWalls: ["nord", "sud"] },
    { bounds: area(14, 11, 5, 5), openings: [{ id: "a", wall: "nord", offset: 0 }, { id: "b", wall: "sud", offset: 0 }], artWalls: ["est"] },
  ];
  const spansOf = (shape) => shape.artWalls.map((wall) => {
    const alongX = wall === "nord" || wall === "sud";
    const lo = alongX ? shape.bounds.west : shape.bounds.north;
    const hi = alongX ? shape.bounds.east : shape.bounds.south;
    return { wall, from: (lo + hi) / 2 - (hi - lo) * 0.3, to: (lo + hi) / 2 + (hi - lo) * 0.3 };
  });
  const promotions = Array.from({ length: 12 }, (_, p) => {
    const memory = createDecorMemory();
    return Array.from({ length: 24 }, (_, r) => {
      const shape = shapes[(p + r) % shapes.length];
      const context = { ...shape, barrierDistance: settings.barriers.distance, doorWidth, wallHeight: settings.rooms.height, artSpans: spansOf(shape) };
      return planRoomDecorDetailed(context, { seed: hashString(`P${p}|salle ${r}`), memory, wallHeight: settings.rooms.height });
    });
  });
  const rooms = promotions.flat();
  const setOf = (plan) => new Set(plan.items.map((i) => i.model));
  const everUsed = new Set();
  let coins = 0, withSeat = 0, withWall = 0, withLustre = 0, empty = 0;
  const fingerprints = new Set();
  for (const promotion of promotions) {
    const counts = new Map();
    promotion.forEach((plan, index) => {
      assert.equal(setOf(plan).size, plan.items.length, "un modele deux fois dans une salle");
      if (index > 0) {
        const shared = [...setOf(plan)].filter((m) => setOf(promotion[index - 1]).has(m)).length;
        assert.ok(shared <= 1, `salles voisines : ${shared} modeles en commun`);
        assert.notEqual(plan.template, promotion[index - 1].template, "meme composition deux salles de suite");
      }
      for (const item of plan.items) counts.set(item.model, (counts.get(item.model) ?? 0) + 1);
    });
    for (const [model, uses] of counts) if (DECOR[model].statue) assert.ok(uses <= STATUE_CAP, `la statue ${model} sert ${uses} fois dans une promotion`);
    assert.ok(Math.max(...counts.values()) <= PROMOTION_CAP, `un modele sert ${Math.max(...counts.values())} fois dans une promotion`);
    assert.ok(counts.size >= 35, `promotion peu variee : ${counts.size} modeles distincts`);
  }
  for (const plan of rooms) {
    for (const item of plan.items) everUsed.add(item.model);
    if (plan.template === "coins") coins++;
    if (plan.items.some((i) => SEAT_POOL.includes(i.model))) withSeat++;
    if (plan.items.some((i) => i.mount === "wall")) withWall++;
    if (plan.items.some((i) => i.mount === "ceiling")) withLustre++;
    if (plan.items.length === 0) empty++;
    fingerprints.add([...setOf(plan)].sort().join());
  }
  const n = rooms.length;
  assert.equal(new Set(rooms.map((r) => r.template)).size, TEMPLATES.length);
  assert.ok(coins / n < 0.3, `trop de salles « quatre coins » : ${coins}/${n}`);
  assert.ok(withSeat / n < 0.8 && withSeat / n > 0.1, `salles avec banc : ${withSeat}/${n}`);
  assert.ok(withWall / n > 0.1 && withWall / n < 0.3, `salles avec objet mural : ${withWall}/${n}`);
  assert.ok(withLustre / n > 0.25 && withLustre / n < 0.75, `salles avec lustre : ${withLustre}/${n}`);
  assert.ok(empty / n < 0.03, `salles vides : ${empty}/${n}`);
  assert.ok(fingerprints.size / n > 0.95, `ensembles d'objets distincts : ${fingerprints.size}/${n}`);
  assert.ok(everUsed.size >= 40, `modeles utilises : ${everUsed.size}`);
  const again = (() => {
    const memory = createDecorMemory();
    return Array.from({ length: 24 }, (_, r) => {
      const shape = shapes[r % shapes.length];
      return planRoomDecorDetailed({ ...shape, barrierDistance: settings.barriers.distance, doorWidth, wallHeight: settings.rooms.height, artSpans: spansOf(shape) }, { seed: hashString(`P0|salle ${r}`), memory, wallHeight: settings.rooms.height });
    });
  })();
  const once = (() => {
    const memory = createDecorMemory();
    return Array.from({ length: 24 }, (_, r) => {
      const shape = shapes[r % shapes.length];
      return planRoomDecorDetailed({ ...shape, barrierDistance: settings.barriers.distance, doorWidth, wallHeight: settings.rooms.height, artSpans: spansOf(shape) }, { seed: hashString(`P0|salle ${r}`), memory, wallHeight: settings.rooms.height });
    });
  })();
  assert.deepEqual(again, once, "la suite de salles doit etre deterministe");
  ok(`diversite du decor : 12 promotions de 24 salles, ${everUsed.size} modeles utilises, 35 modeles distincts au moins par promotion, aucun modele deux fois dans une salle, voisines avec au plus un modele commun, chaque modele au plus ${PROMOTION_CAP} fois par promotion, six compositions sans repetition d'une salle a l'autre, moins de 30 % de salles « quatre coins », objets muraux et lustres presents, deterministe`);
}

{
  const { WALL_AXES } = await load("src/museum/scene/Room.ts");
  const { horizontalExtent } = await load("src/museum/artworks/createArtwork.ts");
  const bounds = { west: 20, east: 34, north: -63, south: -50 };
  const cx = 27, cz = -56.5;
  const centers = { nord: [cx, bounds.north], sud: [cx, bounds.south], est: [bounds.east, cz], ovest: [bounds.west, cz] };
  for (const wall of ["nord", "sud", "est", "ovest"]) {
    const right = WALL_AXES[wall].right;
    const alongX = wall === "nord" || wall === "sud";
    const axis = alongX ? 0 : 1;
    const center = centers[wall][axis];
    for (const offset of [0, 1.7, -2.3]) {
      const world = center + (axis === 0 ? right.x : right.z) * offset;
      const point = doorPoint({ id: "p", wall, offset }, bounds);
      near(alongX ? point.x : point.z, world, 1e-9);
      near(alongX ? point.z : point.x, alongX ? centers[wall][1] : centers[wall][0], 1e-9);
    }
    const frame = { artwork: { width: 1, height: 0.7 }, wall, position: 1.9 };
    const extent = { left: 0.6, right: 1.4 };
    const [span] = artSpansOf([frame], bounds, () => extent);
    const lowWorld = center + (axis === 0 ? right.x : right.z) * (1.9 - 0.6);
    const highWorld = center + (axis === 0 ? right.x : right.z) * (1.9 + 1.4);
    near(span.from, Math.min(lowWorld, highWorld), 1e-9);
    near(span.to, Math.max(lowWorld, highWorld), 1e-9);
    assert.equal(span.wall, wall);
  }
  const two = artSpansOf([{ artwork: {}, wall: "nord", position: -3 }, { artwork: {}, wall: "nord", position: 2.5 }, { artwork: {}, wall: "est", position: 0 }], bounds, () => ({ left: 0.5, right: 0.5 }));
  assert.equal(two.length, 2);
  const nordSpan = two.find((x) => x.wall === "nord");
  near(nordSpan.from, cx - 3.5, 1e-9);
  near(nordSpan.to, cx + 3, 1e-9);
  const real = horizontalExtent({ width: 1, height: 0.7, texts: { fr: { title: "x" }, en: { title: "x" } } });
  assert.ok(real.left > 0.5 && real.right > real.left, "l'emprise reelle d'un tableau inclut son etiquette");

  const ctx = { bounds, openings: [{ id: "n", wall: "nord", offset: 0 }, { id: "s", wall: "sud", offset: 0 }], artWalls: [], barrierDistance: settings.barriers.distance, doorWidth };
  for (const rect of doorClearances(ctx)) assert.ok(rect.minX < cx && rect.maxX > cx, "la zone devant la porte doit etre centree sur la porte meme loin de l'origine");
  const deep = doorClearances(ctx, 4);
  near(deep[0].maxZ - deep[0].minZ, 4);
  assert.equal(pathways(ctx).length, 1);
  assert.equal(pathways({ ...ctx, openings: [{ id: "n", wall: "nord", offset: 0 }, { id: "e", wall: "est", offset: 0 }] }).length, 0, "pas de couloir entre deux portes de murs voisins");

  for (const gone of ["banniere", "colonne-brisee", "lanterne", "rideau", "torche-murale", "buste-pierre", "sculpture-tortue", "colonne", "colonne-fine", "colonne-temple"]) {
    assert.equal(DECOR[gone], undefined, `${gone} doit rester retire`);
    assert.ok(!fs.existsSync(path.join(PROJECT, "public", "models", `${gone}.glb`)));
    for (const pool of [CORNER_POOL, SEAT_POOL, CENTER_POOL, EDGE_POOL, WALL_POOL, CEILING_POOL]) assert.ok(!pool.includes(gone));
  }
  const statues = Object.entries(DECOR).filter(([, m]) => m.statue).map(([name]) => name);
  assert.ok(statues.length >= 17, `pas assez de statues differentes : ${statues.length}`);
  assert.ok(statues.every((name) => CORNER_POOL.includes(name) || CENTER_POOL.includes(name)));
  assert.equal(STATUE_CAP, 1);
  ok("coherence : portes situees sur le vrai repere des murs (loin de l'origine aussi), emprise des tableaux sur chaque mur, zone de 4 m devant les portes, couloir entre portes opposees seulement, modeles signales retires, 17 statues differentes");
}

{
  const THREE = await import("three");
  const { createLibraryScene } = await load("src/museum/scene/libraryScene.ts");
  const thickness = settings.rooms.wallThickness;
  const doorH = settings.rooms.door.height;
  for (const n of [0, 2, 9, 30]) {
    const hall = planHall(hallInput(n));
    const plan = planLibrary({ bounds: hall.bounds, wallThickness: thickness });
    const { interior } = plan;
    near(interior.maxX, hall.bounds.west - thickness, 1e-9);
    near(interior.maxX - interior.minX, LIBRARY_LENGTH, 1e-9);
    const doorZ = (hall.bounds.north + hall.bounds.south) / 2;
    near((interior.minZ + interior.maxZ) / 2, doorZ, 1e-9);
    assert.ok(interior.maxZ - interior.minZ >= doorWidth + 0.6, "couloir trop etroit pour la porte");
    assert.ok(LIBRARY_HEIGHT >= doorH + 0.1 && LIBRARY_DOOR_HEIGHT < LIBRARY_HEIGHT);
    assert.equal(LIBRARY_WIDTH, interior.maxZ - interior.minZ);
    assert.ok(2 * LIBRARY_DOOR_HALF >= 1.6 && LIBRARY_DOOR_HALF < LIBRARY_WIDTH / 2, "la porte ouverte laisse passer");
    for (const b of plan.boxes) {
      assert.ok(b.max[0] <= (b.kind === "floor" ? hall.bounds.west + 0.011 : interior.maxX + 1e-9), `${b.name} entre dans le hall`);
      assert.ok(b.min[0] < b.max[0] && b.min[1] < b.max[1] && b.min[2] < b.max[2], `${b.name} vide`);
    }
    const floor = plan.boxes.find((b) => b.name === "sol");
    assert.ok(floor.min[0] <= interior.minX && floor.min[2] <= interior.minZ && floor.max[2] >= interior.maxZ && floor.max[1] <= 0);
    const wallBoxes = plan.colliders;
    assert.equal(wallBoxes.length, 4);
    const hit = (x, z, y = 1) => wallBoxes.some((c) => x > c.min[0] && x < c.max[0] && z > c.min[2] && z < c.max[2] && y > c.min[1] && y < c.max[1]);
    for (let x = interior.minX + 0.5; x < interior.maxX - 0.01; x += 0.25) {
      for (const z of [doorZ - 1.1, doorZ, doorZ + 1.1]) assert.ok(!hit(x, z), `le couloir est bouche en (${x.toFixed(2)}, ${z})`);
      assert.ok(hit(x, interior.minZ - 0.1) && hit(x, interior.maxZ + 0.1), "mur absent le long du couloir");
    }
    const endX = interior.minX - 0.1;
    for (const z of [doorZ - 0.9, doorZ - 0.4, doorZ, doorZ + 0.4, doorZ + 0.9]) assert.ok(!hit(endX, z), `la porte du fond est bouchee en z = ${z.toFixed(2)}`);
    for (const z of [doorZ - 1.05, doorZ + 1.05, doorZ - 1.5, doorZ + 1.5]) assert.ok(hit(endX, z), `mur du fond absent a cote de la porte (z = ${z.toFixed(2)})`);
    assert.ok(!hit(interior.maxX - 0.1, doorZ, 1) && !hit(hall.bounds.west - thickness / 2, doorZ));
    assert.ok(!plan.boxes.some((b) => b.name.startsWith("battant")), "plus de battants fermes");
    for (const name of ["cadre-haut", "cadre-nord", "cadre-sud", "linteau"]) assert.ok(plan.boxes.some((b) => b.name === name), `${name} absent`);
    assert.ok(plan.sign.y - plan.sign.height / 2 >= LIBRARY_DOOR_HEIGHT && plan.sign.y + plan.sign.height / 2 < LIBRARY_HEIGHT);
    near(plan.sign.z, doorZ, 1e-9);
    assert.ok(plan.sign.x > interior.minX && plan.sign.x < interior.minX + 0.3);
    assert.deepEqual(planLibrary({ bounds: hall.bounds, wallThickness: thickness }), plan);
    assert.deepEqual(JSON.parse(JSON.stringify(plan)), plan);
  }
  const scene = createLibraryScene(planLibrary({ bounds: planHall(hallInput(2)).bounds, wallThickness: thickness }), { name: "Bibliotheque" });
  const names = [];
  scene.group.traverse((o) => { if (o.isMesh) names.push(o.name); });
  for (const name of ["mur-nord", "mur-sud", "mur-fond-nord", "mur-fond-sud", "linteau", "sol", "plafond", "cadre-haut", "panneau-bibliotheque"]) assert.ok(names.includes(name), `${name} absent`);
  assert.equal(scene.colliders.length, 4);
  assert.ok(scene.colliders.every((c) => c.isBox3 && c.max.x > c.min.x && c.max.y > c.min.y && c.max.z > c.min.z));
  const parent = new THREE.Group();
  parent.add(scene.group);
  scene.dispose();
  assert.equal(scene.group.parent, null);
  scene.dispose();
  const noLibrary = planHall(hallInput(2, { library: undefined }));
  assert.equal(noLibrary.library, false);
  assert.ok(!noLibrary.openings.some((o) => o.wall === "ovest"));
  ok("bibliotheque : porte sur le mur ouest du hall, couloir de 3,2 m sur 7 m dans l'axe, plafond plus haut que la porte, murs pleins sauf une porte ouverte de 1,9 m au fond avec cadre, linteau et panneau, liberes avec le hall");
}

{
  const rows = rowGeometry();
  assert.equal(planBookSlots(0).slots.filter((s) => s.kind === "course").length, 0);
  assert.equal(planBookSlots(0).slots.length, EGG_COUNT);
  assert.equal(EGG_COUNT, LIBRARY_EGGS.length, "un easter egg par emplacement");
  for (const n of [0, 1, 7, 14, 15, 20, 28, 60, 84, 200]) {
    const { slots, reserved } = planBookSlots(n);
    const shown = Math.min(n, 6 * Math.ceil(n / Math.max(1, Math.ceil(n / COURSES_PER_CASE))));
    const courses = slots.filter((s) => s.kind === "course");
    assert.equal(courses.length, n, `${n} cours : ${courses.length} livres`);
    assert.ok(shown >= 0);
    assert.deepEqual(courses.map((s) => s.index), Array.from({ length: n }, (_, i) => i), "indices consecutifs");
    const perCase = new Map();
    for (const s of courses) perCase.set(s.caseName, (perCase.get(s.caseName) ?? 0) + 1);
    for (const [name, count] of perCase) assert.ok(count <= Math.ceil(n / Math.min(6, Math.ceil(n / COURSES_PER_CASE))) && count <= 84, `${name} : ${count} livres`);
    const innerWidth = CASE.width - 0.14;
    const byRowCase = new Map();
    for (const s of slots) {
      const key = `${s.caseName}|${s.row}`;
      if (s.kind === "course") assert.equal(s.row, COURSE_ROW);
      const row = rows[s.row];
      assert.ok(s.y - s.h / 2 >= row.floor - 1e-3 && s.y + s.h / 2 <= row.floor + row.height + 1e-3, `livre ${s.kind} ${s.index} deborde de son etagere`);
      assert.ok(Math.abs(s.x) + s.w / 2 <= innerWidth / 2 + 1e-6, `livre ${s.kind} ${s.index} sort du meuble`);
      const span = reserved[s.caseName]?.[s.row];
      assert.ok(span && s.x - s.w / 2 >= span.from - 1e-6 && s.x + s.w / 2 <= span.to + 1e-6, `emplacement non reserve pour ${s.kind} ${s.index}`);
      if (s.kind === "egg") assert.ok(!byRowCase.has(key), `deux easter eggs sur la meme etagere (${key})`);
      byRowCase.set(key, true);
    }
    for (const [name, byRow] of Object.entries(reserved)) for (const [row, span] of Object.entries(byRow)) assert.ok(span.from < span.to && span.from >= -innerWidth / 2 - 1e-6 && span.to <= innerWidth / 2 + 1e-6, `${name} ${row} : emplacement hors du meuble`);
  }
  assert.ok(planBookSlots(20).slots.filter((s) => s.kind === "course").every((s) => s.caseName.startsWith("meuble-ouest")), "les cours sont sur le mur du fond, vu en entrant");
  const eggs = planBookSlots(20).slots.filter((s) => s.kind === "egg");
  assert.equal(new Set(eggs.map((s) => `${s.caseName}${s.row}`)).size, EGG_COUNT);
  assert.ok(new Set(eggs.map((s) => s.caseName)).size >= 4, "les easter eggs sont repartis dans la salle");
  for (const egg of LIBRARY_EGGS) {
    for (const lang of ["fr", "en"]) {
      assert.ok(egg.title[lang].length >= 3 && egg.title[lang].length <= 40, `titre ${lang} : ${egg.title[lang]}`);
      assert.ok(egg.special || egg.text[lang].length >= 20, `texte ${lang} trop court`);
    }
    assert.match(egg.color, /^#[0-9a-f]{6}$/i);
  }
  const sample = [
    { period: "2025-2026", filiere: "B", annee: "1", intitule: "Zeta" },
    { period: "2024-2025", filiere: "B", annee: "1", intitule: "Alpha" },
    { period: "2025-2026", filiere: "A", annee: "2", intitule: "Mu" },
    { period: "2025-2026", filiere: "A", annee: "1", intitule: "Mu" },
  ];
  assert.deepEqual(orderCourses(sample).map((c) => `${c.period}|${c.filiere}|${c.annee}|${c.intitule}`), ["2024-2025|B|1|Alpha", "2025-2026|A|1|Mu", "2025-2026|A|2|Mu", "2025-2026|B|1|Zeta"]);
  assert.deepEqual(sample[0].intitule, "Zeta", "le tri ne modifie pas l'original");
  ok("livres de la salle : un livre par cours sur le mur du fond (14 par meuble au plus), douze easter eggs repartis sur quatre meubles au moins, chacun sur sa propre etagere, tous dans leur emplacement reserve et dans le meuble, cours tries par promotion, filiere, annee, intitule");
}

{
  const { eggView, dailyLine, dailyIndex, counterLines, DAILY_LINES, LIBRARY_EGGS: eggs } = await import("../src/museum/data/libraryEggs.ts");
  const { readFound, saveFound, bumpOpens } = await import("../src/museum/data/eggProgress.ts");
  const total = eggs.length;
  assert.equal(total, 12);
  assert.equal(total, EGG_COUNT);
  for (const lang of ["fr", "en"]) assert.equal(new Set(eggs.map((e) => e.title[lang])).size, total, `titres ${lang} uniques`);
  assert.deepEqual(eggs.map((e) => e.special).filter(Boolean), ["daily", "counter", "final"]);
  assert.equal(eggs.at(-1).special, "final", "le livre noir est le dernier");
  eggs.forEach((egg, i) => {
    for (const lang of ["fr", "en"]) {
      const lines = egg.text[lang] === "" ? [] : egg.text[lang].split("\n");
      assert.ok(lines.length <= 4 && lines.every((l) => l.length <= 190), `egg ${i} ${lang} : lignes trop longues ou trop nombreuses`);
      if (i < total - 1) assert.ok(egg.hint && egg.hint[lang].length >= 20 && egg.hint[lang].length <= 130, `indice ${lang} de l'egg ${i}`);
    }
    if (i === total - 1) assert.equal(egg.hint, undefined, "le dernier livre n'a pas d'indice");
  });
  assert.equal(DAILY_LINES.fr.length, DAILY_LINES.en.length);
  assert.ok(DAILY_LINES.fr.length >= 14 && new Set(DAILY_LINES.fr).size === DAILY_LINES.fr.length && new Set(DAILY_LINES.en).size === DAILY_LINES.en.length);
  const size = DAILY_LINES.fr.length;
  const day = (offset) => new Date(2026, 5, 10 + offset, 12);
  assert.equal(dailyIndex(day(0), size), dailyIndex(day(size), size), "la citation revient apres un cycle complet");
  assert.notEqual(dailyLine(day(0), "fr"), dailyLine(day(1), "fr"), "la citation change chaque jour");
  assert.equal(new Set(Array.from({ length: size }, (_, k) => dailyLine(day(k), "fr"))).size, size, "chaque citation sort une fois par cycle");
  assert.equal(dailyLine(new Date(2026, 5, 10, 1), "fr"), dailyLine(new Date(2026, 5, 10, 23), "fr"), "meme citation toute la journee");
  assert.ok(dailyIndex(new Date(1999, 0, 1), size) >= 0 && dailyIndex(new Date(1999, 0, 1), size) < size, "une date ancienne ne donne pas d'index negatif");
  const seen = new Set();
  for (const opens of [1, 2, 3, 4, 7, 10, 25]) for (const lang of ["fr", "en"]) {
    const lines = counterLines(opens, lang);
    assert.ok(lines.length >= 1 && lines.every((l) => l.length > 5));
    if (lang === "fr") seen.add(lines.join("|").replace(/\d+/g, "N"));
  }
  assert.equal(seen.size, 6, "le compteur change de ton a chaque palier (1, 2, 3, 4-6, 7-9, 10 et plus)");
  assert.ok(counterLines(25, "fr").join(" ").includes("25") && counterLines(25, "fr").join(" ").includes("cours"), "apres dix ouvertures il renvoie vers les vrais cours");
  const finalIndex = total - 1;
  const none = eggView(0, "fr", { found: new Set(), opens: 1, date: day(0) });
  assert.equal(none.number, 1);
  assert.equal(none.total, total);
  assert.equal(none.found, 1);
  assert.ok(none.unlocked && none.hint && none.lines.length >= 3);
  assert.equal(eggView(0, "en", { found: new Set([0, 0, 3]), opens: 1, date: day(0) }).found, 2, "un livre deja trouve ne compte qu'une fois");
  assert.equal(eggView(0, "fr", { found: new Set([-4, 99, 2]), opens: 1, date: day(0) }).found, 2, "les numeros hors plage sont ignores");
  const almost = new Set(Array.from({ length: total - 2 }, (_, i) => i));
  const locked = eggView(finalIndex, "fr", { found: almost, opens: 1, date: day(0) });
  assert.ok(!locked.unlocked && locked.found === total - 2 && locked.hint === null, "le livre noir reste ferme");
  assert.ok(locked.lines.join(" ").includes("1 livre mystère"), "il annonce combien il en reste");
  const almostPlural = eggView(finalIndex, "en", { found: new Set([0, 1]), opens: 1, date: day(0) });
  assert.ok(!almostPlural.unlocked && almostPlural.lines.join(" ").includes(`${total - 1 - 2} mystery books`));
  const all = new Set(Array.from({ length: total - 1 }, (_, i) => i));
  const open = eggView(finalIndex, "fr", { found: all, opens: 1, date: day(0) });
  assert.ok(open.unlocked && open.found === total && open.lines.length >= 3 && open.lines.join(" ").includes(String(total)), "tous trouves : le livre noir s'ouvre");
  assert.ok(!eggView(finalIndex, "fr", { found: new Set([...all, finalIndex].filter((v) => v !== 3)), opens: 1, date: day(0) }).unlocked, "il en manque un : toujours ferme");
  const dailyView = eggView(5, "fr", { found: new Set(), opens: 1, date: day(2) });
  assert.ok(dailyView.lines.includes(dailyLine(day(2), "fr")));
  const mem = () => {
    const store = new Map();
    return { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, String(v)), store };
  };
  const storage = mem();
  assert.equal(readFound(storage).size, 0);
  saveFound(storage, new Set([7, 2, 11]));
  assert.deepEqual([...readFound(storage)], [2, 7, 11], "progression sauvegardee et triee");
  storage.setItem("ali-musee-secrets", "[1, 1.5, \"2\", -3, 99, null, 4]");
  assert.deepEqual([...readFound(storage)].sort(), [1, 4], "seuls les entiers valides sont gardes");
  storage.setItem("ali-musee-secrets", "{pas du json");
  assert.equal(readFound(storage).size, 0, "stockage corrompu : on repart de zero sans erreur");
  assert.equal(readFound(null).size, 0);
  assert.equal(bumpOpens(storage, 6), 1);
  assert.equal(bumpOpens(storage, 6), 2);
  assert.equal(bumpOpens(storage, 3), 1, "un compteur par livre");
  storage.setItem("ali-musee-ouvertures", "[1,2]");
  assert.equal(bumpOpens(storage, 6), 1, "compteur corrompu : on repart de un");
  assert.equal(bumpOpens(null, 6), 1);
  const refusing = { getItem: () => { throw new Error("prive"); }, setItem: () => { throw new Error("plein"); } };
  assert.equal(readFound(refusing).size, 0);
  assert.doesNotThrow(() => saveFound(refusing, new Set([1])));
  assert.equal(bumpOpens(refusing, 1), 1, "navigation privee : tout fonctionne sans memoire");
  ok("livres mystères : douze titres uniques en deux langues, une chaine d'indices du premier au dernier, citation du jour qui change chaque jour et cycle sans repetition, compteur qui reagit a chaque palier et renvoie vers les cours, livre noir verrouille tant qu'il en manque (singulier et pluriel) et ouvert a douze sur douze, progression sauvegardee, stockage absent, corrompu ou refuse sans erreur");
}

{
  const THREE = await import("three");
  const { naturalize } = await load("src/museum/scene/naturalize.ts");
  const named = (name, color = 0xff66cc) => Object.assign(new THREE.MeshStandardMaterial({ color }), { name });
  const sources = { leaves: named("TreeLeaves"), wood: named("TreeWood"), outline: named("BlackOutline", 0), water: named("Water"), stone: named("Path01"), other: named("Lamp_Stand_01") };
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const root = new THREE.Group();
  const add = (material, x, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, 0, z);
    root.add(mesh);
    return mesh;
  };
  const treeA = add([sources.leaves, sources.wood, sources.outline], 0, 0);
  const treeB = add(sources.leaves, 0, 0);
  const treeC = add(sources.leaves, 1, 0);
  const water = add(sources.water, 5, 5);
  const stone = add(sources.stone, 6, 6);
  const lamp = add(sources.other, 7, 7);
  const natural = naturalize(root);
  const [leaves, wood, outline] = treeA.material;
  assert.ok(leaves.isMeshStandardMaterial && leaves !== sources.leaves && leaves.map && leaves.color.g > leaves.color.r && leaves.color.g > leaves.color.b, "le feuillage devient vert, avec une texture");
  assert.ok(wood.isMeshStandardMaterial && wood.map && wood !== sources.wood, "le tronc a une ecorce");
  assert.equal(outline.visible, false, "le contour noir de dessin anime disparait");
  assert.equal(treeA.material.length, 3, "un mesh a plusieurs materiaux garde ses groupes");
  assert.equal(treeB.material, leaves, "deux arbres au meme endroit partagent leur materiau");
  assert.notEqual(treeC.material.color.getHex(), leaves.color.getHex(), "les arbres ne sont pas tous du meme vert");
  assert.ok(water.material.transparent && water.material.opacity < 1 && water.material.color.b > water.material.color.r, "eau bleutee et transparente");
  assert.ok(stone.material.color.r > 0.4 && Math.abs(stone.material.color.r - stone.material.color.b) < 0.15 && !stone.material.map, "pierre neutre, sans motif colore");
  assert.equal(lamp.material, sources.other, "un materiau inconnu est laisse tel quel");
  for (const source of [sources.leaves, sources.wood, sources.outline, sources.water, sources.stone]) assert.equal(source.color.getHex() === 0xff66cc || source.name === "BlackOutline", true, "les materiaux d'origine, partages par les modeles, ne sont pas modifies");
  let disposedMaterials = 0;
  let disposedTextures = 0;
  const created = new Set([leaves, wood, outline, water.material, stone.material, treeC.material]);
  for (const m of created) m.addEventListener("dispose", () => disposedMaterials++);
  for (const tex of [leaves.map, wood.map]) tex.addEventListener("dispose", () => disposedTextures++);
  let originalsDisposed = 0;
  for (const m of Object.values(sources)) m.addEventListener("dispose", () => originalsDisposed++);
  natural.dispose();
  assert.equal(disposedMaterials, created.size, "tous les materiaux crees sont liberes");
  assert.equal(disposedTextures, 2, "les deux textures sont liberees");
  assert.equal(originalsDisposed, 0, "les materiaux d'origine ne sont pas liberes");
  const again = naturalize(new THREE.Group());
  assert.doesNotThrow(() => again.dispose(), "une scene vide ne pose pas de probleme");
  ok("parvis naturel : feuillage vert varie avec texture, ecorce, contours noirs supprimes, eau bleutee transparente, pierre neutre, materiaux inconnus et originaux intacts, ressources creees toutes liberees");
}

{
  const hall = planHall(hallInput(2));
  const context = { bounds: { west: -5, east: 5, north: -10, south: 0 }, openings: [{ id: "s", wall: "sud", offset: 0 }], artWalls: ["nord"], barrierDistance: settings.barriers.distance, doorWidth, wallHeight: settings.rooms.height, artSpans: [{ wall: "nord", from: -3, to: 3 }] };
  let found = null;
  for (let seed = 0; seed < 200 && !found; seed++) {
    const items = planRoomDecorDetailed(context, { seed, wallHeight: settings.rooms.height }).items;
    if (items.some((i) => i.mount === "ceiling") && items.some((i) => i.mount === "wall") && items.filter((i) => i.mount === "floor").length >= 3) found = items;
  }
  assert.ok(found, "un decor avec sol, mur et plafond existe pour le test");
  const floor = found.filter((i) => i.mount === "floor");
  assert.deepEqual(limitDecor(found, Infinity), found);
  assert.notEqual(limitDecor(found, Infinity), found, "une copie, pas l'original");
  assert.deepEqual(limitDecor(found, 0), []);
  const two = limitDecor(found, 2);
  assert.equal(two.length, 2);
  assert.ok(two.every((i) => i.mount === "floor"), "le sol passe avant le plafond et le mur");
  assert.deepEqual(two, floor.slice(0, 2), "ordre d'origine conserve");
  const withCeiling = limitDecor(found, floor.length + 1);
  assert.equal(withCeiling.filter((i) => i.mount === "ceiling").length, 1, "puis le plafond avant le mur");
  assert.equal(withCeiling.filter((i) => i.mount === "wall").length, 0);
  assert.deepEqual(withCeiling, found.filter((i) => withCeiling.includes(i)), "ordre d'origine conserve");
  assert.deepEqual(limitDecor(found, 4), limitDecor(found, 4));
  assert.equal(found.length, JSON.parse(JSON.stringify(found)).length, "l'original n'est pas modifie");
  const tiers = (await import("../src/lib/quality.mjs")).TIERS;
  assert.ok(tiers.basse.decorMax < tiers.moyenne.decorMax && tiers.moyenne.decorMax < tiers.haute.decorMax && tiers.haute.decorMax === Infinity && tiers.basse.decorMax >= 3);
  assert.ok(hall.decor.length > tiers.basse.decorMax, "le hall depasse la limite du niveau bas");
  ok("decor allege : la limite garde le sol d'abord, puis le plafond, puis le mur, dans l'ordre d'origine, sans modifier le plan ; niveaux bas 4, moyen 7, haut sans limite");
}

{
  const THREE = await import("three");
  const { createLibraryScene } = await load("src/museum/scene/libraryScene.ts");
  const { TILE_SIZE } = await import("../src/museum/rooms/libraryPlan.ts");
  const thickness = settings.rooms.wallThickness;
  for (const n of [0, 2, 9, 30]) {
    const hall = planHall(hallInput(n));
    const plan = planLibrary({ bounds: hall.bounds, wallThickness: thickness });
    const { tiles, interior } = plan;
    near(tiles.minX, interior.minX, 1e-9);
    near(tiles.maxX, hall.bounds.west + 0.01, 1e-9);
    near(tiles.minZ, interior.minZ, 1e-9);
    near(tiles.maxZ, interior.maxZ, 1e-9);
    assert.equal(tiles.size, TILE_SIZE);
    assert.ok(TILE_SIZE >= 0.3 && TILE_SIZE <= 0.8, "des carreaux de taille réaliste");
    assert.ok(!hit2(plan.colliders, tiles.maxX - 0.2, (tiles.minZ + tiles.maxZ) / 2), "carreaux sous le passage");
  }
  function hit2(boxes, x, z) {
    return boxes.some((c) => x > c.min[0] && x < c.max[0] && z > c.min[2] && z < c.max[2]);
  }
  const plan = planLibrary({ bounds: planHall(hallInput(2)).bounds, wallThickness: thickness });
  const scene = createLibraryScene(plan, { name: "Bibliotheque" });
  const floor = scene.group.getObjectByName("carreaux");
  assert.ok(floor && floor.isMesh, "le sol du couloir est carrelé");
  const width = plan.tiles.maxX - plan.tiles.minX;
  const depth = plan.tiles.maxZ - plan.tiles.minZ;
  near(floor.geometry.parameters.width, width, 1e-6);
  near(floor.geometry.parameters.height, depth, 1e-6);
  assert.ok(floor.position.y > 0 && floor.position.y < 0.01, "les carreaux affleurent le sol");
  near(floor.rotation.x, -Math.PI / 2, 1e-9);
  const map = floor.material.map;
  assert.ok(map && map.wrapS === THREE.RepeatWrapping && map.wrapT === THREE.RepeatWrapping);
  near(map.repeat.x * TILE_SIZE * 2, width, 1e-6);
  near(map.repeat.y * TILE_SIZE * 2, depth, 1e-6);
  const sol = plan.boxes.find((b) => b.name === "sol");
  assert.ok(floor.position.y > sol.max[1], "les carreaux sont posés sur le sol");
  scene.dispose();
  ok("couloir : sol carrelé sur toute sa longueur et sa largeur (carreaux de 50 cm, deux couleurs), posé sur le sol sans le traverser, libéré avec le couloir");
}

{
  const hall = planHall(hallInput(2));
  const thickness = settings.rooms.wallThickness;
  const plan = planReadingRoom({ bounds: hall.bounds, wallThickness: thickness });
  const seats = plan.boxes.filter((b) => /^bib-chaise-\d-(-1|1)-(-0\.55|0\.55)-assise$/.test(b.name));
  const backs = plan.boxes.filter((b) => /-dossier$/.test(b.name));
  const tops = plan.boxes.filter((b) => /^bib-table-\d-plateau$/.test(b.name));
  assert.equal(seats.length, 8, "huit chaises, quatre par table");
  assert.equal(backs.length, 8);
  assert.equal(tops.length, 2);
  assert.equal(plan.colliders.filter((c) => /^bib-chaise-.*-emprise$/.test(c.name)).length, 8, "chaque chaise a sa collision");
  for (const seat of seats) {
    const table = tops.find((tp) => tp.name.split("-")[2] === seat.name.split("-")[2]);
    assert.ok(seat.max[1] >= 0.4 && seat.max[1] <= 0.5, `assise a ${seat.max[1]} m`);
    assert.ok(table.max[1] - seat.max[1] >= 0.25, "assez de place pour les jambes sous la table");
    const gap = seat.min[0] >= table.max[0] ? seat.min[0] - table.max[0] : table.min[0] - seat.max[0];
    assert.ok(gap >= 0 && gap <= 0.35, `la chaise est a ${gap.toFixed(2)} m de la table`);
    assert.ok(seat.min[2] >= table.min[2] && seat.max[2] <= table.max[2], "la chaise est le long de la table");
    const back = backs.find((b) => b.name.startsWith(seat.name.replace("-assise", "")));
    const sideOut = seat.min[0] >= table.max[0];
    assert.ok(sideOut ? back.min[0] > (seat.min[0] + seat.max[0]) / 2 : back.max[0] < (seat.min[0] + seat.max[0]) / 2, "le dossier est du cote oppose a la table");
    assert.ok(back.min[1] >= seat.max[1] - 1e-9 && back.max[1] - seat.max[1] >= 0.3, "dossier assez haut");
  }
  ok("chaises : quatre par table, assise a hauteur de chaise, place pour les jambes, collées a la table sans la traverser, dossier du cote exterieur, chacune avec sa collision");
}

{
  const catalog = await buildMuseumCatalog({ root: path.join(PROJECT, "fixtures"), base: "/b" });
  assert.ok(Array.isArray(catalog.courses) && catalog.courses.length >= 2, "le catalogue du musee porte les cours");
  const direct = loadCourseEntries({ root: path.join(PROJECT, "fixtures"), base: "/b" });
  assert.deepEqual(catalog.courses, direct, "le musee et la page Cours lisent les memes donnees");
  for (const course of catalog.courses) {
    assert.ok(course.intitule.length > 0 && !/[_]/.test(course.intitule), `intitule : ${course.intitule}`);
    assert.ok(course.filiereLabel.length > 0 && !/[_]/.test(course.filiereLabel), `filiere : ${course.filiereLabel}`);
    assert.match(course.period, /^\d{4}-\d{4}$/);
    for (const support of course.supports) {
      assert.ok(support.nom && support.ext && /^(\/b\/data\/|https:\/\/)/.test(support.url), `lien : ${support.url}`);
      assert.ok(!/\s/.test(support.url) && !/["'<>]/.test(support.url), "lien sur : ni espace ni caractere dangereux");
    }
  }
  assert.ok(catalog.courses.some((c) => c.supports.length > 0), "au moins un cours a des supports");
  const hostile = fs.mkdtempSync(path.join(os.tmpdir(), "ali-liens-"));
  fs.cpSync(path.join(PROJECT, "fixtures", "2023-2024"), path.join(hostile, "2023-2024"), { recursive: true });
  const courseDir = path.join(hostile, "2023-2024", "cours", "Ingenierie", "Algorithmique Avancee", "1");
  fs.writeFileSync(path.join(courseDir, "liens.json"), JSON.stringify([{ name: "piege.pdf", url: "javascript:alert(1)" }, { name: "autre.pdf", url: "//autre.example/x" }, { name: "bon.pdf", url: "https://drive.google.com/file/d/ok/view" }]));
  const hostileSupports = loadCourseEntries({ root: hostile, base: "/b" }).flatMap((c) => c.supports);
  assert.ok(hostileSupports.every((s) => /^(\/b\/data\/|https:\/\/)/.test(s.url)), "aucun lien dangereux n'atteint le musee");
  assert.ok(hostileSupports.some((s) => s.nom.startsWith("bon") && s.url === "https://drive.google.com/file/d/ok/view"), "le lien Drive valide est conserve");
  assert.ok(!hostileSupports.some((s) => /piege|autre/.test(s.nom)), "un lien dangereux sans fichier local est ecarte, sans erreur");
  fs.rmSync(hostile, { recursive: true, force: true });
  for (const good of ["https://drive.google.com/file/d/abc/view?usp=sharing", "/b/data/a%20b.pdf", "/data/x.pdf"]) assert.equal(safeLink(good), good, good);
  for (const bad of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,<script>1</script>", "http://non-securise.example/x", "//autre-site.example/x", "vbscript:x", "https://x.example/a b", "https://x.example/\"onmouseover=\"1", "https://x.example/<s>", "", null, undefined, 42, {}]) assert.equal(safeLink(bad), null, String(bad));
  const ordered = orderCourses(catalog.courses);
  assert.equal(ordered.length, catalog.courses.length);
  assert.deepEqual(orderCourses([...catalog.courses].reverse()), ordered, "l'ordre ne depend pas de l'ordre d'arrivee");
  assert.ok(Array.isArray((await buildMuseumCatalog({ root: path.join(PROJECT, "fixtures", "invalid", "pdf-manquant"), base: "" })).courses), "donnees incompletes : jamais de blocage");
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), "ali-vide-"));
  assert.deepEqual((await buildMuseumCatalog({ root: empty, base: "" })).courses, [], "aucun cours : la salle reste ouverte sans livre de cours");
  ok("cours de la bibliotheque : meme source que la page Cours, intitules et filieres sans tirets bas, liens surs, ordre stable, donnees incompletes ou absentes sans blocage");
}

{
  const THREE = await import("three");
  const { createReadingRoomScene } = await load("src/museum/scene/libraryScene.ts");
  const thickness = settings.rooms.wallThickness;
  const radius = 0.35;
  for (const n of [0, 2, 9, 30]) {
    const hall = planHall(hallInput(n));
    const bounds = hall.bounds;
    const corridor = planLibrary({ bounds, wallThickness: thickness });
    const plan = planReadingRoom({ bounds, wallThickness: thickness });
    const { interior } = plan;
    const doorZ = (bounds.north + bounds.south) / 2;
    near(interior.maxX, corridor.interior.minX - LIBRARY_WALL, 1e-9);
    near(interior.maxX - interior.minX, READING_LENGTH, 1e-9);
    near(interior.maxZ - interior.minZ, READING_WIDTH, 1e-9);
    near((interior.minZ + interior.maxZ) / 2, doorZ, 1e-9);
    assert.ok(interior.maxX < bounds.west - LIBRARY_LENGTH, "la salle est derriere le couloir, hors du hall");
    assert.ok(READING_HEIGHT >= CASE.height + 0.6, "le plafond laisse de la place au dessus des meubles");
    for (const b of plan.boxes) assert.ok(b.min[0] < b.max[0] && b.min[1] < b.max[1] && b.min[2] < b.max[2], `${b.name} vide`);
    const outer = { minX: interior.minX - LIBRARY_WALL, maxX: corridor.interior.minX, minZ: interior.minZ - LIBRARY_WALL, maxZ: interior.maxZ + LIBRARY_WALL };
    for (const b of plan.boxes) {
      assert.ok(b.min[0] >= outer.minX - 1e-6 && b.max[0] <= outer.maxX + 1e-6 && b.min[2] >= outer.minZ - 1e-6 && b.max[2] <= outer.maxZ + 1e-6, `${b.name} sort de la salle`);
    }
    assert.equal(plan.cases.length, 6);
    assert.equal(plan.lamps.length, 2);
    assert.equal(plan.colliders.length, 5 + 6 + 2 + 8);
    const feet = plan.cases.map(caseFootprint);
    for (const f of feet) {
      assert.ok(f.min[0] >= interior.minX - 1e-6 && f.max[0] <= interior.maxX + 1e-6 && f.min[2] >= interior.minZ - 1e-6 && f.max[2] <= interior.maxZ + 1e-6, `${f.name} sort de la salle`);
      near(Math.min(f.max[0] - f.min[0], f.max[2] - f.min[2]), CASE.depth, 1e-6);
      assert.ok(Math.max(f.max[0] - f.min[0], f.max[2] - f.min[2]) >= CASE.width - 1e-6);
    }
    const overlap = (a, b) => a.min[0] < b.max[0] - 1e-6 && a.max[0] > b.min[0] + 1e-6 && a.min[2] < b.max[2] - 1e-6 && a.max[2] > b.min[2] + 1e-6;
    const solids = plan.colliders.filter((c) => !c.name.startsWith("bib-mur"));
    for (let i = 0; i < solids.length; i++) for (let j = i + 1; j < solids.length; j++) assert.ok(!overlap(solids[i], solids[j]), `${solids[i].name} et ${solids[j].name} se chevauchent`);
    const walls = plan.colliders.filter((c) => c.name.startsWith("bib-mur"));
    for (const w of walls) for (const s of solids) assert.ok(!(s.min[0] < w.max[0] - 0.05 && s.max[0] > w.min[0] + 0.05 && s.min[2] < w.max[2] - 0.05 && s.max[2] > w.min[2] + 0.05), `${s.name} traverse ${w.name}`);

    const blockers = [...plan.colliders, ...corridor.colliders];
    const free = (x, z) => {
      const inRoom = x >= interior.minX && x <= interior.maxX && z >= interior.minZ && z <= interior.maxZ;
      const inCorridor = x >= corridor.interior.minX - 0.05 && x <= corridor.interior.maxX && z >= corridor.interior.minZ && z <= corridor.interior.maxZ;
      if (!inRoom && !inCorridor) return false;
      return !blockers.some((c) => x > c.min[0] - radius && x < c.max[0] + radius && z > c.min[2] - radius && z < c.max[2] + radius);
    };
    const step = 0.2;
    const key = (i, j) => `${i},${j}`;
    const startX = corridor.interior.minX + 1;
    const seen = new Set([key(0, 0)]);
    const queue = [[0, 0]];
    while (queue.length) {
      const [i, j] = queue.pop();
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + di;
        const nj = j + dj;
        if (seen.has(key(ni, nj)) || !free(startX + ni * step, doorZ + nj * step)) continue;
        seen.add(key(ni, nj));
        queue.push([ni, nj]);
      }
    }
    assert.ok(free(startX, doorZ), "le depart dans le couloir est bloque");
    const reach = (x, z) => {
      const i = Math.round((x - startX) / step);
      const j = Math.round((z - doorZ) / step);
      return seen.has(key(i, j));
    };
    for (const item of plan.cases) {
      const nx = Math.round(Math.sin(item.rotation));
      const nz = Math.round(Math.cos(item.rotation));
      assert.ok(reach(item.x + nx * 1.1, item.z + nz * 1.1), `on ne peut pas atteindre ${item.name} depuis la porte`);
    }
    for (const lamp of plan.lamps) assert.ok(reach(lamp.x, interior.minZ + READING_WIDTH / 2 + TABLE_SIZE.z / 2 + 0.9) && reach(lamp.x, interior.minZ + READING_WIDTH / 2 - TABLE_SIZE.z / 2 - 0.9), "table inaccessible par ses petits cotes");
    assert.ok(reach(interior.minX + 1.4, interior.minZ + 1.4) && reach(interior.minX + 1.4, interior.maxZ - 1.4), "les coins de la salle sont accessibles");

    let books = 0;
    for (const item of plan.cases) {
      const rows = planCaseRows(item.salt);
      assert.equal(rows.length, 5);
      for (const row of rows) books += row.books.length;
    }
    assert.ok(books >= 2000, `${books} livres`);
    assert.deepEqual(planReadingRoom({ bounds, wallThickness: thickness }), plan);
    assert.deepEqual(JSON.parse(JSON.stringify(plan)), plan);
  }

  const bounds = planHall(hallInput(2)).bounds;
  const plan = planReadingRoom({ bounds, wallThickness: thickness, courseCount: 20 });
  const sampleCourses = Array.from({ length: 20 }, (_, i) => ({ filiere: i < 10 ? "A" : "B", filiereLabel: i < 10 ? "A" : "B", intitule: `Cours ${i}`, annee: "1", period: "2025-2026", volumeHoraire: 10 + i, supports: [] }));
  const scene = createReadingRoomScene(plan, { anisotropy: 4, courses: sampleCourses });
  const names = [];
  let instanced = 0;
  scene.group.traverse((o) => {
    if (o.isMesh) names.push(o.name);
    if (o.isInstancedMesh) instanced++;
  });
  for (const name of ["bib-parquet", "bib-lampe-1-abat-jour", "bib-lampe-0-halo", "bib-course-0", "bib-course-19", "bib-egg-0", "bib-egg-7"]) assert.ok(names.includes(name), `${name} absent`);
  const fused = names.filter((n) => n.startsWith("bib-fusion-"));
  assert.ok(fused.length >= 3 && fused.length <= 12, `${fused.length} blocs fusionnes`);
  const drawCalls = (group) => {
    let draws = 0;
    group.traverse((o) => {
      if (o.isMesh) draws += Array.isArray(o.material) ? o.geometry.groups.length : 1;
    });
    return draws;
  };
  const draws = drawCalls(scene.group);
  assert.ok(draws <= 190, `${draws} appels de dessin pour la salle : trop pour un telephone`);
  const light = createReadingRoomScene(plan, { anisotropy: 1, courses: sampleCourses, lowDetail: true });
  const lightDraws = drawCalls(light.group);
  assert.ok(lightDraws <= draws - 30, `le mode basse qualite doit alleger la salle (${lightDraws} contre ${draws})`);
  assert.equal(light.pickables.length, 20 + EGG_COUNT, "les livres a ouvrir restent tous la en basse qualite");
  light.dispose();
  assert.ok(instanced >= 5 && instanced <= 60, `${instanced} groupes de livres`);
  assert.equal(scene.colliders.length, plan.colliders.length);
  assert.ok(scene.colliders.every((c) => c.isBox3 && c.max.x > c.min.x && c.max.y > c.min.y && c.max.z > c.min.z));
  assert.equal(scene.pickables.length, 20 + EGG_COUNT);
  assert.ok(scene.pickables.every((m) => m.userData.libraryBook && ["course", "egg"].includes(m.userData.libraryBook.kind)));
  const first = scene.pickables[0];
  const rest = first.position.z;
  scene.setHovered(first);
  assert.ok(first.position.z > rest + 0.02, "le livre survole sort de l'etagere");
  scene.setHovered(scene.pickables[1]);
  near(first.position.z, rest, 1e-9);
  scene.setHovered(null);
  assert.ok(scene.pickables.every((m) => Math.abs(m.position.z - m.userData.restZ) < 1e-9), "plus aucun livre sorti");
  const parent = new THREE.Group();
  parent.add(scene.group);
  scene.dispose();
  assert.equal(scene.group.parent, null);
  scene.dispose();
  ok("salle de lecture : 8,4 m sur 10 m derriere la porte, six meubles a livres contre les murs, deux tables avec huit chaises et lampes, aucun chevauchement, meubles et tables accessibles depuis la porte avec une marge de 35 cm, plus de 2000 livres regroupes par materiau, pieces fixes fusionnees, livres de cours et easter eggs cliquables, liberee proprement");
}

{
  const THREE = await import("three");
  const { viewFrustum, roomBox, seenBy } = await load("src/museum/rooms/viewCulling.ts");
  const params = { buildRadius: settings.rooms.buildRadius, shellRadius: settings.rooms.shellRadius };
  assert.equal(levelFor(0, false, params), "furnished", "la salle courante est toujours meublee");
  assert.equal(levelFor(0, true, params), "furnished");
  for (const d of [1, 2]) {
    assert.equal(levelFor(d, true, params), "furnished", `salle vue a ${d}`);
  }
  assert.equal(levelFor(1, false, params), "shell", "une voisine non vue garde ses murs (collisions)");
  assert.equal(levelFor(2, false, params), "none", "une salle eloignee non vue n'est pas chargee");
  assert.equal(levelFor(params.buildRadius + 1, true, params), "shell");
  assert.equal(levelFor(params.shellRadius + 1, true, params), "none");
  assert.equal(levelFor(params.shellRadius + 1, false, params), "none");
  for (let d = 0; d <= 8; d++) for (const seen of [true, false]) {
    const level = levelFor(d, seen, params);
    if (d > params.shellRadius) assert.equal(level, "none");
    if (d <= 1) assert.notEqual(level, "none", "les salles adjacentes gardent toujours leurs murs");
  }
  assert.ok(isSeen(1000, 1000) && isSeen(1000 + VIEW_KEEP_MS, 1000) && !isSeen(1001 + VIEW_KEEP_MS, 1000));
  assert.ok(wantsImages("furnished", 0, false, 1) && wantsImages("furnished", 1, true, 1));
  assert.ok(!wantsImages("furnished", 1, false, 1) && !wantsImages("shell", 1, true, 1) && !wantsImages("furnished", 2, true, 1) && !wantsImages("none", 0, true, 1));
  assert.ok(extraWanted(0, 0, true) && extraWanted(VIEW_DROP_MS, 0, false) && !extraWanted(VIEW_DROP_MS + 1, 0, false) && extraWanted(10 * VIEW_DROP_MS, 0, true));
  assert.ok(VIEW_KEEP_MS >= 3000 && VIEW_DROP_MS >= VIEW_KEEP_MS && VIEW_INTERVAL_MS >= 100 && VIEW_INTERVAL_MS <= 500);

  const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 200);
  const height = settings.rooms.height;
  const rooms = [
    { west: -5, east: 5, north: -5, south: 5 },
    { west: -5, east: 5, north: -15.2, south: -5.2 },
    { west: -5, east: 5, north: -25.4, south: -15.4 },
    { west: -5, east: 5, north: 5.2, south: 15.2 },
    { west: 12, east: 22, north: -5, south: 5 },
  ].map((b) => roomBox(b, height));
  camera.position.set(0, 1.6, 0);
  camera.lookAt(0, 1.6, -20);
  camera.updateMatrixWorld(true);
  const ahead = seenBy(viewFrustum(camera, 1), rooms);
  assert.deepEqual(ahead, [true, true, true, false, false], "regard vers le nord : la salle, la suivante et la suivante");
  camera.lookAt(0, 1.6, 20);
  camera.updateMatrixWorld(true);
  assert.deepEqual(seenBy(viewFrustum(camera, 1), rooms), [true, false, false, true, false], "regard vers le sud");
  camera.lookAt(20, 1.6, 0);
  camera.updateMatrixWorld(true);
  assert.deepEqual(seenBy(viewFrustum(camera, 1), rooms), [true, false, false, false, true], "regard vers l'est");
  const wide = seenBy(viewFrustum(camera, 1.3), rooms);
  assert.ok(wide[0] && wide[4], "l'elargissement garde ce qui est vu");
  const near1 = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 200);
  near1.position.set(0, 1.6, 4); near1.lookAt(0, 1.6, 10); near1.updateMatrixWorld(true);
  assert.ok(seenBy(viewFrustum(near1, 1.0), rooms)[3] && !seenBy(viewFrustum(near1, 1.0), rooms)[1]);
  const slightlyLeft = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 200);
  slightlyLeft.position.set(0, 1.6, 4);
  slightlyLeft.lookAt(Math.tan(THREE.MathUtils.degToRad(58)) * 12, 1.6, -12 + 4);
  slightlyLeft.updateMatrixWorld(true);
  assert.ok(!seenBy(viewFrustum(slightlyLeft, 1.0), [roomBox({ west: -30, east: -20, north: -15, south: -5 }, height)])[0]);
  assert.ok(seenBy(viewFrustum(slightlyLeft, 1.0), [roomBox({ west: 8, east: 12, north: -20, south: -10 }, height)])[0]);
  assert.ok(viewFrustum(camera, 1.5) !== undefined);
  ok("chargement selon la vue : salle courante toujours chargee, voisine non vue gardee en murs seulement (collisions), eloignee non vue ddechargee, images seulement pour ce qui est vu, maintien de 5 s ; visibilite des salles testee avec une vraie camera dans les quatre directions");
}

{
  document.createElementNS = (ns, name) => (name === "img" ? new (class { constructor() { this.l = {}; this.width = 1; this.height = 1; this.style = {}; } addEventListener(t, f) { this.l[t] = f; } removeEventListener() {} set src(v) { this._s = v; setTimeout(() => this.l.load && this.l.load({}), 0); } get src() { return this._s; } })() : document.createElement(name));
  globalThis.self = globalThis;
  globalThis.ProgressEvent ??= class ProgressEvent { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } };
  const THREE = await import("three");
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (req) => {
    const url = typeof req === "string" ? req : req.url;
    const m = /\/m\/([^/?]+\.glb)/.exec(url);
    if (m) return new Response(fs.readFileSync(path.join(PROJECT, "public", "models", m[1])));
    return new Response("", { status: 404 });
  };
  const { RoomManager } = await load("src/museum/rooms/RoomManager.ts");
  globalThis.__collisions = { resolveCollisionsSync: (await import("../src/museum/controls/collisions.ts")).resolveCollisions };
  const { shiftBranch: _unused } = await import("../src/museum/rooms/branchPlan.ts");
  const cat = await buildMuseumCatalog({ root: path.join(PROJECT, "fixtures"), base: "/b" });
  const hall = planHall(hallInput(cat.periods.length, { doors: cat.periods.map((p) => ({ id: "promo:" + p.id, label: p.label })) }));
  const hallRoom = { section: { id: "hall", name: { fr: "Hall", en: "Hall" }, wall: "#ddd" }, artworks: hall.layout.placed.map((p) => p.artwork), hall };
  const renderer = { domElement: { addEventListener() {} }, compileAsync: async () => {}, initTexture() {}, capabilities: { getMaxAnisotropy: () => 1 } };
  const cam = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 200);
  const mgr = new RoomManager({ scene: new THREE.Scene(), renderer, camera: cam, room: settings.rooms, layout: layoutOptions, barriers: settings.barriers, hang: { maxAnisotropy: 1, reflections: new THREE.Texture(), spotStrength: 1 }, lights: { count: 8, fadeDuration: 0.3 }, modelsBase: "http://x/m", outsideUrl: "/b/outside/x.webp", environment: new THREE.Texture(), onRoomChange() {} });
  mgr.plan([hallRoom]);
  mgr.arrange(0);
  mgr.currentIndex = 0;
  const period = cat.periods[0];
  const plans = planRooms(period.artworks, period.sections, settings.visit.perRoom, supplyFor(period.id, allocateCatalogArt(cat.art, cat.periods, settings.visit.perRoom)), period.id);
  assert.ok(mgr.attach(plans, hall.openings.find((o) => o.wall === "nord").id));
  const t0 = performance.now() + 100_000;
  const doorViolations = [];
  const doorPoint = (slot, opening) => {
    const { west, east, north, south } = slot.info.bounds;
    const cx = (west + east) / 2;
    const cz = (north + south) / 2;
    if (opening.wall === "nord") return [cx + opening.offset, north];
    if (opening.wall === "sud") return [cx - opening.offset, south];
    if (opening.wall === "est") return [east, cz + opening.offset];
    return [west, cz - opening.offset];
  };
  const checkDoors = (label) => {
    const { resolveCollisionsSync } = globalThis.__collisions;
    mgr.slots.forEach((slot, si) => {
      if (!slot.room) return;
      for (const opening of slot.info.openings) {
        if (opening.leaf && !slot.opened.has(opening.id)) continue;
        if (opening.glass) continue;
        if (si === 1 && opening.wall === "sud" && !mgr.slots[0].opened.has(mgr.branchDoor)) continue;
        const [x, z] = doorPoint(slot, opening);
        for (const d of [-0.6, 0, 0.6]) {
          const along = opening.wall === "nord" || opening.wall === "sud" ? [x + d, z] : [x, z + d];
          const pos = new THREE.Vector3(along[0], 1.6, along[1]);
          resolveCollisionsSync(pos, settings.player.radius, mgr.colliders);
          if (Math.hypot(pos.x - along[0], pos.z - along[1]) > 0.02) doorViolations.push(`${label} : salle ${si}, porte ${opening.id} (${opening.wall}) bloquee a d=${d}`);
        }
      }
    });
  };
  const look = (x, z, tx, tz, at) => { cam.position.set(x, 1.6, z); cam.lookAt(tx, 1.6, tz); cam.updateMatrixWorld(true); mgr.updateView(cam, at); checkDoors(`vue (${x.toFixed(0)},${z.toFixed(0)}) t=${Math.round(at - t0)}`); };
  const first = () => mgr.slots[1];
  const hallSlot = () => mgr.slots[0];

  look(0, 3, hall.openings.find((o) => o.wall === "nord").offset, -12, t0);
  assert.ok(first().room && first().artworks, "la premiere salle, vue par la porte, est meublee");
  {
    const expected = new Set();
    for (const slot of mgr.slots.slice(1, 3)) for (const item of slot.info.decor) expected.add(`http://x/m/${DECOR[item.model].file}`);
    assert.ok(expected.size >= 3, "les deux premieres salles ont du decor a precharger");
    assert.deepEqual([...mgr.warmedModels].sort(), [...expected].sort(), "des l'ouverture de la porte, le decor des deux premieres salles est precharge, pas plus");
    const far = new Set();
    for (const slot of mgr.slots.slice(3)) for (const item of slot.info.decor) far.add(`http://x/m/${DECOR[item.model].file}`);
    assert.ok(![...far].some((url) => !expected.has(url) && mgr.warmedModels.includes(url)), "les salles plus lointaines ne sont pas prechargees");
  }
  {
    const { resolveCollisions } = await import("../src/museum/controls/collisions.ts");
    const door = hall.openings.find((o) => o.wall === "nord");
    const northZ = hall.bounds.north;
    const radius = settings.player.radius;
    const walk = (x, fromZ, toZ) => {
      const pos = new THREE.Vector3(x, 1.6, fromZ);
      const dir = Math.sign(toZ - fromZ);
      for (let step = 0; step < 400 && (toZ - pos.z) * dir > 0.02; step++) {
        pos.z += dir * 0.04;
        resolveCollisions(pos, radius, mgr.colliders);
      }
      return pos;
    };
    const stuck = [];
    mgr.openLeaf(door.id, false);
    for (const dx of [-0.8, -0.4, 0, 0.4, 0.8]) {
      const goes = walk(door.offset + dx, northZ + 2.5, northZ - 4);
      if (goes.z > northZ - 3.9) stuck.push(`aller dx=${dx} bloque en z=${goes.z.toFixed(2)} (mur nord a ${northZ.toFixed(2)})`);
      const back = walk(door.offset + dx, northZ - 4, northZ + 2.5);
      if (back.z < northZ + 2.4) stuck.push(`retour dx=${dx} bloque en z=${back.z.toFixed(2)}`);
    }
    assert.deepEqual(stuck, [], "on peut traverser la porte ouverte, dans les deux sens : " + stuck.join(" | "));
  }
  assert.ok(hallSlot().artworks, "la salle courante est meublee");
  assert.ok(hallSlot().outsideScene === null, "le parvis n'est pas charge quand on ne le regarde pas (apres 8 s)");

  look(0, 3, 0, 20, t0 + 4_000);
  assert.ok(first().room, "les murs de la voisine restent pour les collisions");
  assert.ok(first().artworks, "la voisine vue il y a moins de 5 s reste meublee");
  assert.ok(hallSlot().outsideScene, "le parvis se charge quand on regarde vers la porte vitree");

  look(0, 3, 0, 20, t0 + 12_000);
  assert.ok(first().artworks === null, "la voisine non vue depuis plus de 5 s est demeublee");
  assert.ok(first().room, "mais garde ses murs");
  assert.ok(hallSlot().outsideScene, "le parvis reste tant qu'il est regarde");
  assert.ok(mgr.slots[2].room === null || mgr.slots[2].artworks === null, "la salle suivante non vue n'est pas meublee");
  assert.ok(hallSlot().library, "le couloir de la bibliotheque reste charge tant qu'on est dans le hall (collisions)");

  look(0, 3, hall.openings.find((o) => o.wall === "nord").offset, -12, t0 + 12_300);
  assert.ok(first().artworks, "elle se remeuble des qu'on la regarde de nouveau");

  look(0, 3, hall.openings.find((o) => o.wall === "nord").offset, -12, t0 + 12_350);
  const calls = [];
  const original = mgr.arrange.bind(mgr);
  mgr.arrange = (...args) => { calls.push(args); return original(...args); };
  look(0, 3, hall.openings.find((o) => o.wall === "nord").offset, -12, t0 + 12_360);
  assert.equal(calls.length, 0, "la mise a jour de la vue est limitee a un passage tous les 250 ms");

  look(0, 3, hall.openings.find((o) => o.wall === "nord").offset, -12, t0 + 21_000);
  assert.ok(hallSlot().outsideScene === null, "le parvis est decharge 8 s apres avoir cesse d'etre regarde");
  assert.ok(hallSlot().artworks && first().artworks);

  const doorZ = (hall.bounds.north + hall.bounds.south) / 2;
  assert.ok(hallSlot().reading === null, "la salle de lecture n'est pas chargee tant qu'on ne regarde pas la porte du fond");
  look(0, doorZ, hall.bounds.west - 30, doorZ, t0 + 21_500);
  assert.ok(hallSlot().reading, "elle se charge quand la porte du fond est dans le champ");
  const roomColliders = hallSlot().reading.colliders;
  assert.ok(roomColliders.length > 10 && roomColliders.every((c) => mgr.colliders.includes(c)), "ses collisions sont actives");
  look(0, 3, 0, 20, t0 + 31_000);
  assert.ok(hallSlot().reading === null, "elle est dechargee 10 s apres avoir cesse d'etre vue");
  assert.ok(roomColliders.every((c) => !mgr.colliders.includes(c)), "ses collisions sont retirees avec elle");
  look(hall.bounds.west - 3, doorZ, hall.bounds.east, doorZ, t0 + 31_500);
  assert.ok(hallSlot().reading, "dans le couloir elle est chargee meme le dos tourne a la porte");
  look(hall.bounds.west - 3, doorZ, hall.bounds.east, doorZ, t0 + 60_000);
  assert.ok(hallSlot().reading, "et elle y reste tant qu'on est dans le couloir");
  look(0, 3, 0, 20, t0 + 61_000);
  look(0, 3, 0, 20, t0 + 72_000);
  assert.ok(hallSlot().reading === null, "de retour dans le hall, elle est dechargee");
  {
    const door = hall.openings.find((o) => o.wall === "nord");
    const northZ = hall.bounds.north;
    const insideZ = northZ - 5;
    mgr.setCurrent(1);
    look(door.offset, insideZ, door.offset, insideZ - 12, t0 + 100_000);
    look(door.offset, insideZ, door.offset, insideZ - 12, t0 + 109_000);
    assert.ok(hallSlot().artworks === null, "dans la promotion, le hall non vu depuis plus de 5 s est demeuble");
    look(door.offset, northZ - 1, door.offset, northZ + 12, t0 + 110_000);
    mgr.setCurrent(0);
    look(door.offset, northZ + 1.5, door.offset, northZ + 12, t0 + 111_000);
    assert.ok(hallSlot().artworks, "le hall est remeuble quand on revient");
    const walkBack = (x) => {
      const pos = new THREE.Vector3(x, 1.6, northZ - 3);
      const { resolveCollisionsSync } = globalThis.__collisions;
      for (let step = 0; step < 400 && pos.z < northZ + 2; step++) {
        pos.z += 0.04;
        resolveCollisionsSync(pos, settings.player.radius, mgr.colliders);
      }
      return pos.z;
    };
    for (const dx of [-0.6, 0, 0.6]) assert.ok(walkBack(door.offset + dx) >= northZ + 1.9, `apres un sejour dans la promotion, la porte ouverte bloque le retour (dx=${dx})`);
  }
  globalThis.fetch = realFetch;
  assert.deepEqual(doorViolations, [], "une porte ouverte est toujours franchissable : " + doorViolations.slice(0, 6).join(" | "));
  ok("RoomManager : la salle de lecture ne se charge que vue par la porte du fond ou quand on est dans le couloir, collisions comprises ; la voisine vue est meublee, devient murs seuls 5 s apres avoir quitte la vue, se remeuble au regard ; le parvis ne se charge que regarde et se decharge 8 s apres ; le couloir de la bibliotheque reste (collisions) dans le hall ; mise a jour limitee a 4 par seconde");
}

{
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  assert.ok(!Object.keys(DECOR).some((name) => /colonne|pilier|pilastre/.test(name)), "plus aucun pilier dans le catalogue");
  assert.ok(!fs.readdirSync(path.join(PROJECT, "public", "models")).some((f) => /colonne|livre/.test(f)), "plus de modele de colonne ni de livre");
  for (const pool of [CORNER_POOL, SEAT_POOL, CENTER_POOL, EDGE_POOL, WALL_POOL, CEILING_POOL]) assert.ok(!pool.some((m) => /colonne/.test(m)));
  for (const n of [0, 2, 9]) assert.ok(!planHall(hallInput(n)).decor.some((i) => /colonne/.test(i.model)), "plus de colonne dans le hall");
  const outside = planOutside({ bounds: planHall(hallInput(2)).bounds, doorX: 0, doorWidth, wallThickness: settings.rooms.wallThickness, wallHeight: settings.rooms.height });
  assert.ok(!outside.items.some((i) => /colonne/.test(i.model)), "plus de colonne sur le parvis");
  assert.ok(!outside.boxes.some((b) => /poutre|toit|pilier/.test(b.name)), "plus de porche sur le parvis");
  const code = walk(path.join(PROJECT, "src", "museum")).filter((f) => /\.(ts|css)$/.test(f)).map((f) => fs.readFileSync(f, "utf8")).join("\n");
  assert.ok(!/createBookStand|planCenterLecterns|role: 'book'/.test(code), "plus de livre 3D de lecture dans le musee (les livres de la bibliotheque sont des cours et des easter eggs)");
  assert.ok(!/\.glb/.test(JSON.stringify(Object.values(DECOR).filter((m) => /colonne/.test(m.file)))));
  const museumData = fs.readFileSync(path.join(PROJECT, "src", "lib", "museum-data.mjs"), "utf8");
  assert.ok(!/buildBook|role: "book"/.test(museumData));
  const layout = fs.readFileSync(path.join(PROJECT, "src", "layouts", "Layout.astro"), "utf8");
  assert.ok(!/Les archives/.test(layout), "plus de lien « Les archives » dans la barre du haut");
  ok("retraits demandes : plus de pilier ni de colonne (catalogue, familles, hall, parvis, fichiers), plus de livre 3D dans le musee, plus de « Les archives » dans la barre du haut");
}

{
  assert.ok(new Set(WALL_COLORS).size >= 10 && WALL_COLORS.every((c) => /^#[0-9a-f]{6}$/.test(c)), "au moins 10 couleurs de murs distinctes");
  assert.ok(FLOOR_TONES.length >= 5 && TRIM_COLORS.length >= 4);
  assert.deepEqual(roomStyle(42, "#d0c4ac"), roomStyle(42, "#d0c4ac"));
  const floors = new Set(), trims = new Set(), walls = new Set();
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const lightness = (c) => { const [r, g, b] = hex(c); return (Math.max(r, g, b) + Math.min(r, g, b)) / 2; };
  for (let seed = 0; seed < 500; seed++) {
    for (const base of WALL_COLORS) {
      const tinted = tintWall(base, seed);
      assert.match(tinted, /^#[0-9a-f]{6}$/);
      assert.ok(Math.abs(lightness(tinted) - lightness(base)) <= 0.036 + 0.006, `${base} -> ${tinted} change trop de clarte`);
    }
    const style = roomStyle(seed, "#d0c4ac");
    assert.ok(style.floor >= 0 && style.floor < FLOOR_TONES.length && style.trim >= 0 && style.trim < TRIM_COLORS.length);
    floors.add(style.floor); trims.add(style.trim); walls.add(style.wall);
  }
  assert.equal(floors.size, FLOOR_TONES.length);
  assert.equal(trims.size, TRIM_COLORS.length);
  assert.ok(walls.size > 100, `teintes de murs : ${walls.size}`);
  assert.equal(tintWall("rouge", 1), "rouge");
  assert.deepEqual(FLOOR_TONES[0].hue, [29, 35]);
  assert.ok(FLOOR_TONES.every((t) => /^#[0-9a-f]{6}$/.test(t.base) && t.hue[0] < t.hue[1] && t.lightness[0] < t.lightness[1]));
  assert.ok(new Set(FLOOR_TONES.map((t) => t.lightness[0])).size === FLOOR_TONES.length, "parquets trop semblables");

  const sections = [{ id: "filiere:A", name: { fr: "A", en: "A" }, wall: "#ddd" }];
  const works = Array.from({ length: 60 }, (_, i) => ({ id: `A/${i}`, texts: { fr: { title: `P${i}` }, en: { title: `P${i}` } }, section: "filiere:A", width: 0.39, height: 0.52, image: "/p.jpg" }));
  const none = () => undefined;
  const seedsOf = (scope) => planRooms(works, sections, 6, none, scope).map((r) => r.seed);
  assert.deepEqual(seedsOf("2031-2032"), seedsOf("2031-2032"));
  assert.notDeepEqual(seedsOf("2031-2032"), seedsOf("2032-2033"), "deux promotions ne doivent pas avoir les memes salles");
  assert.equal(new Set(seedsOf("x")).size, seedsOf("x").length);
  const styles = seedsOf("2031-2032").map((seed) => roomStyle(seed, "#d0c4ac"));
  let changed = 0;
  styles.slice(1).forEach((st, i) => { if (st.floor !== styles[i].floor || st.trim !== styles[i].trim || st.wall !== styles[i].wall) changed++; });
  assert.ok(changed === styles.length - 1, "deux salles voisines ont exactement la meme ambiance");
  ok("ambiance : 10 couleurs de murs, teinte de mur propre a chaque salle (clarte bornee), 5 parquets, 4 moulures, graines differentes d'une promotion a l'autre, voisines jamais identiques");
}

{
  const OPPOSITE = { nord: "sud", sud: "nord", est: "ovest", ovest: "est" };
  const person = (section, i) => ({ id: `${section}/p${i}`, texts: { fr: { title: `P${i}` }, en: { title: `P${i}` } }, section, width: 0.39, height: 0.52, image: "/p.jpg" });
  const sections = Array.from({ length: 8 }, (_, i) => ({ id: `filiere:F${i}`, name: { fr: `F${i}`, en: `F${i}` }, wall: "#ddd" }));
  sections.push({ id: "direction", name: { fr: "Direction", en: "Administration" }, wall: "#ddd" });
  const artworks = [];
  sections.forEach((section, i) => {
    if (section.id.startsWith("filiere:")) {
      artworks.push({ id: `${section.id}/groupe`, texts: { fr: { title: "G" }, en: { title: "G" } }, section: section.id, role: "group", width: 1.5, height: 1, image: "/g.jpg" });
    }
    for (let p = 0; p < 3 + i * 2; p++) artworks.push(person(section.id, p));
  });
  const supply = supplyOf("p", sections, artworks);
  const plans = planRooms(artworks, sections, settings.visit.perRoom, supply);

  const intros = plans.filter((p) => p.kind === "intro");
  assert.equal(intros.length, 8);
  assert.ok(intros.every((p) => p.artworks.length === 2 && p.artworks[0].role === "group" && p.section.id.startsWith("filiere:")));
  assert.ok(!plans.some((p) => p.section.id === "direction" && p.kind === "intro"));
  const order = [...new Set(plans.map((p) => p.section.id))];
  assert.deepEqual(order, sections.map((s) => s.id));
  for (const section of sections.filter((s) => s.id.startsWith("filiere:"))) {
    const mine = plans.filter((p) => p.section.id === section.id);
    assert.equal(mine[0].kind, "intro", `${section.id}: la salle de photo doit venir en premier`);
  }
  const people = plans.flatMap((p) => p.artworks).filter((a) => !a.id.includes("@") && a.role !== "group");
  assert.deepEqual(people.map((a) => a.id), artworks.filter((a) => a.role !== "group").map((a) => a.id), "personne perdue, dupliquee ou deplacee");
  const arts = plans.flatMap((p) => p.artworks).filter((a) => a.id.includes("@"));
  assert.equal(new Set(arts.map((a) => a.id)).size, arts.length);
  assert.ok(arts.every((a) => artPool.some((h) => h.image === a.image)));
  const studentRooms = plans.filter((p) => p.kind !== "intro");
  assert.ok(studentRooms.every((p) => p.artworks.filter((a) => a.id.includes("@")).length === 1 && p.artworks.filter((a) => !a.id.includes("@")).length <= settings.visit.perRoom));
  assert.deepEqual(planRooms(artworks, sections, settings.visit.perRoom, supplyOf("p", sections, artworks)), plans);
  assert.equal(planRooms(artworks, sections, 6, () => undefined).flatMap((p) => p.artworks).filter((a) => a.id.includes("@")).length, 0);
  ok("salles d'une promotion : une salle de photo par filiere en premier, puis les salles d'etudiants avec un tableau d'art chacune ; personne perdue ni deplacee, direction sans salle de photo, deterministe");

  const thickness = settings.rooms.wallThickness;
  const floor = planFloor(plans, { ...layoutOptions, wallThickness: thickness });
  assert.equal(floor.length, plans.length);
  for (const [index, placed] of floor.entries()) {
    const plan = plans[index];
    const entrance = placed.doors.previous ?? "sud";
    const exit = placed.doors.next;
    assert.ok(!placed.layout.artWalls.includes(entrance) && !placed.layout.artWalls.includes(exit), `salle ${index}: tableaux sur un mur de passage`);
    for (const wall of placed.layout.artWalls) {
      const length = wall === "nord" || wall === "sud" ? placed.layout.width : placed.layout.depth;
      const list = placed.layout.placed.filter((p) => p.wall === wall).sort((a, b) => a.position - b.position);
      let previousEnd = -length / 2;
      for (const p of list) {
        const e = horizontalExtent(p.artwork);
        assert.ok(p.position - e.left >= previousEnd - 1e-9, `salle ${index}, ${wall}: tableaux qui se chevauchent`);
        previousEnd = p.position + e.right;
        const half = p.artwork.height / 2;
        assert.ok(p.centerHeight - half >= 0.3 - 1e-9 && p.centerHeight + half <= layoutOptions.height - 0.5 + 1e-9, `salle ${index}: tableau mal accroche`);
      }
      assert.ok(previousEnd <= length / 2 + 1e-9, `salle ${index}, ${wall}: depasse du mur`);
    }
    if (plan.kind !== "intro") continue;
    assert.equal(placed.layout.placed.length, 2);
    const [groupItem, artItem] = [placed.layout.placed.find((p) => p.artwork.role === "group"), placed.layout.placed.find((p) => p.artwork.role !== "group")];
    assert.notEqual(groupItem.wall, artItem.wall);
    const facing = OPPOSITE[entrance];
    if (facing !== exit) assert.equal(groupItem.wall, facing, `salle ${index}: la photo de groupe doit faire face a l'entree`);
    const length = placed.layout.width;
    for (const item of [groupItem, artItem]) {
      assert.ok(footprint(item.artwork) <= length - 1.6 + 1e-6, `salle ${index}: image plus large que le mur`);
      assert.ok(item.artwork.height <= 3.2 + 1e-9);
    }
    near(groupItem.artwork.width / groupItem.artwork.height, 1.5, 0.002);
    assert.ok(groupItem.artwork.width >= 4, `salle ${index}: photo de groupe trop petite (${groupItem.artwork.width.toFixed(2)})`);
    const source = artPool.find((h) => h.image === artItem.artwork.image);
    near(artItem.artwork.width / artItem.artwork.height, source.width / source.height, 0.002);
  }
  ok("salles de photo : photo de groupe agrandie sur le mur qui fait face a l'entree (au moins 4 m), image de decor sur un autre mur libre, proportions respectees, rien ne depasse, aucun tableau sur une porte (9 filieres, toutes formes de chemin)");

  for (const ratio of [0.5, 1, 1.5, 2.31, 4, 8]) {
    for (const length of [8.6, 10, 12]) {
      const source = { id: "x", texts: { fr: { title: "x" }, en: { title: "x" } }, section: "s", width: ratio, height: 1 };
      const fitted = fitToWall(source, length, layoutOptions);
      assert.ok(footprint(fitted) <= length - 1.6 + 1e-6, `ratio ${ratio}, mur ${length} : image plus large que le mur (${footprint(fitted).toFixed(2)})`);
      assert.ok(fitted.height <= 3.2 + 1e-9 && fitted.width > 0 && fitted.height > 0);
      near(fitted.width / fitted.height, ratio, 1e-6);
      assert.ok(centerHeightFor(fitted, layoutOptions) !== null, `ratio ${ratio}: image trop haute pour la salle`);
    }
  }
  ok("image de salle de photo : reduite pour tenir dans le mur quel que soit son format (portrait a panoramique 8:1, murs de 8,6 a 12 m), toujours accrochable");

  const hall = planHall(hallInput(5));
  for (const opening of hall.openings.filter((o) => o.wall === "nord")) {
    const shifted = shiftBranch(floor, hall.bounds, opening.offset, thickness);
    assert.equal(shifted.length, floor.length);
    near(shifted[0].bounds.south, hall.bounds.north - thickness);
    near((shifted[0].bounds.west + shifted[0].bounds.east) / 2, opening.offset);
    assert.equal(shifted[0].doors.previous, "sud");
    shifted.slice(1).forEach((s, i) => assert.equal(s.doors.previous, floor[i + 1].doors.previous));
    shifted.forEach((s, i) => {
      assert.ok(s.bounds.south <= hall.bounds.north - thickness + 1e-9, `salle ${i}: dans le hall`);
      assert.equal(s.layout, floor[i].layout);
      near(s.bounds.east - s.bounds.west, floor[i].bounds.east - floor[i].bounds.west);
    });
    for (const [i, a] of shifted.entries()) {
      for (const b of shifted.slice(i + 1)) {
        const apart = a.bounds.east + thickness - 1e-9 <= b.bounds.west || b.bounds.east + thickness - 1e-9 <= a.bounds.west || a.bounds.north - thickness + 1e-9 >= b.bounds.south || b.bounds.north - thickness + 1e-9 >= a.bounds.south;
        assert.ok(apart, `salles ${i} et ${shifted.indexOf(b)} se chevauchent`);
      }
    }
  }
  const single = shiftBranch(floor.slice(0, 1), hall.bounds, -3.6, thickness);
  near((single[0].bounds.west + single[0].bounds.east) / 2, -3.6);
  ok("promotion derriere sa porte : premiere salle centree sur la porte et collee au mur du hall, aucune salle dans le hall ni sur une autre, passage d'entree au sud (5 portes, 9 filieres)");
}
{
  const FRESCO = { width: 1400, height: Math.round((1400 * FRAME_BOX.fresco.height) / FRAME_BOX.fresco.width), margin: 80, center: true, columns: 3 };
  const measure = (text, size) => text.length * size * 0.58;
  const names = (n) => Array.from({ length: n }, (_, i) => `Prénom${i} Nom-de-famille${i}`);
  for (const n of [1, 2, 5, 12, 20, FRESCO_CAPACITY]) {
    const content = { author: "Les contributeurs du projet", title: "Ils ont bâti ce lieu", paragraphs: names(n) };
    const result = layoutPage(content, FRESCO, measure);
    assert.ok(result.fits, `${n} noms : la fresque deborde`);
    assert.ok(result.bodySize >= 22);
    const body = result.lines.filter((l) => l.kind === "body").map((l) => l.text);
    assert.deepEqual([...body].sort(), [...names(n)].sort(), `${n} noms : un nom est perdu, coupe ou duplique`);
    for (const line of result.lines) {
      const half = measure(line.text, line.size) / 2;
      assert.ok(line.x - half >= FRESCO.margin - 1e-9 && line.x + half <= FRESCO.width - FRESCO.margin + 1e-9, `${n} noms : ${line.text} hors des marges`);
      assert.ok(line.y <= FRESCO.height - FRESCO.margin + 1e-9);
    }
    if (n === 1) assert.equal(result.columns, 1);
    if (n >= 20) assert.ok(result.columns >= 2, `${n} noms : devrait passer sur plusieurs colonnes`);
  }
  const crowded = layoutPage({ title: "T", paragraphs: names(300) }, FRESCO, measure);
  assert.equal(crowded.fits, false);
  const readable = JSON.parse(fs.readFileSync(CONTRIBUTORS_FILE, "utf8"));
  assert.ok(Array.isArray(readable) && readable.length >= 1 && readable.every((n) => typeof n === "string" && n.trim() === n && n.length > 0));
  assert.equal(new Set(readable).size, readable.length);
  assert.ok(readable.length <= FRESCO_CAPACITY, `la fresque est prevue pour ${FRESCO_CAPACITY} noms au plus`);
  assert.deepEqual(hallData.fresco.texts.fr.description.split("\n\n"), readable);
  assert.deepEqual(hallData.fresco.texts.en.description.split("\n\n"), readable);
  assert.equal(hallData.fresco.page.center, true);
  assert.equal(hallData.fresco.page.columns, 3);
  assert.ok(!("image" in hallData.fresco));
  ok("fresque des contributeurs : tous les noms entiers, une seule fois, passage automatique sur 2 ou 3 colonnes, dans les marges (1 a 24 noms), depassement signale ; liste lue dans src/data/contributors.json");

  const tmp = path.join(os.tmpdir(), `contrib-${Date.now()}.json`);
  fs.writeFileSync(tmp, JSON.stringify(["Ada Lovelace", "Alan Turing", "Grace Hopper"]));
  const custom = await buildHallCatalog({ base: "/b", contributorsFile: tmp });
  assert.deepEqual(custom.fresco.texts.fr.description.split("\n\n"), ["Ada Lovelace", "Alan Turing", "Grace Hopper"]);
  fs.rmSync(tmp);
  ok("fresque : ajouter un nom dans le fichier suffit, aucun autre fichier a toucher");
}

{
  const webp = fs.readFileSync(path.join(PROJECT, "public", "outside", OUTSIDE_FILE));
  assert.equal(webp.subarray(0, 4).toString(), "RIFF");
  assert.equal(webp.subarray(8, 12).toString(), "WEBP");
  assert.ok(webp.length < 400_000, `panorama trop lourd : ${webp.length}`);
  const license = fs.readFileSync(path.join(PROJECT, "public", "outside", "LICENSE.txt"), "utf8");
  assert.ok(/CC0/.test(license) && /Poly Haven/.test(license) && /Greg Zaal/.test(license));
  assert.equal(OUTSIDE.file, OUTSIDE_FILE);
  assert.equal(hallData.outsideUrl, `/b/outside/${OUTSIDE_FILE}`);
  const angle = sunAngle(OUTSIDE.sunU, OUTSIDE.yaw);
  assert.ok(angle > 10 && angle < 35, `le soleil n'apparait pas devant la porte (${angle.toFixed(1)} degres)`);
  const shift = sunAngle(OUTSIDE.sunU, OUTSIDE.yaw + 0.1) - angle;
  near(shift, (0.1 * 180) / Math.PI, 1e-6);
  assert.ok(OUTSIDE.radius > 50 && OUTSIDE.eye > 1.4 && OUTSIDE.eye < 1.9);
  ok("monde exterieur : panorama WebP leger et sous licence CC0, soleil a 10-35 degres de l'axe de la porte vitree, rotation coherente");
}

{
  const THREE = await import("three");
  const { createArtwork, horizontalExtent: extentOf } = await load("src/museum/artworks/createArtwork.ts");
  const { pickArtworkPart } = await load("src/museum/artworks/pickArtwork.ts");
  const { isDecor } = await load("src/museum/artworks/artworksData.ts");
  const base = (id, role) => ({ id, texts: { fr: { title: id }, en: { title: id } }, section: "hall", width: 1, height: 0.7, image: "/x.jpg", ...(role ? { role } : {}) });
  const wall = { center: new THREE.Vector3(0, 0, 0), right: new THREE.Vector3(1, 0, 0), normal: new THREE.Vector3(0, 0, 1) };
  const context = { frameMaterial: new THREE.MeshStandardMaterial(), maxAnisotropy: 1, ceilingHeight: 4.5, spotStrength: 1 };
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 50);
  camera.position.set(0, 1.5, 3);
  camera.lookAt(0, 1.5, 0);
  const scene = (artwork) => {
    const root = new THREE.Group();
    const group = createArtwork(artwork, wall, 0, 1.5, context);
    root.add(group);
    root.updateMatrixWorld(true);
    return { root, group };
  };
  const centre = new THREE.Vector2(0, 0);

  const decor = scene(base("d", "decor"));
  const person = scene(base("p"));
  const group = scene(base("g", "group"));
  assert.equal(decor.group.getObjectByName("label"), undefined, "un cadre de decor ne doit pas avoir d'etiquette");
  assert.ok(person.group.getObjectByName("label"), "une personne garde son etiquette");
  assert.ok(group.group.getObjectByName("label"), "une photo de groupe garde son etiquette");
  assert.ok(decor.group.userData.spot, "les projecteurs du decor restent");
  assert.equal(pickArtworkPart(centre, camera, decor.root), null, "un cadre de decor ne doit pas etre focalisable");
  assert.equal(pickArtworkPart(centre, camera, person.root)?.group, person.group);
  assert.equal(pickArtworkPart(centre, camera, group.root)?.group, group.group);

  const front = new THREE.Group();
  const behind = createArtwork(base("p2"), { ...wall, center: new THREE.Vector3(0, 0, -0.5) }, 0, 1.5, context);
  front.add(decor.group.clone(), behind);
  front.updateMatrixWorld(true);
  assert.equal(pickArtworkPart(centre, camera, front)?.group, behind, "un cadre de decor ne doit pas masquer une personne placee derriere");

  const a = extentOf(base("x", "decor"));
  near(a.left, a.right);
  assert.ok(extentOf(base("y")).right > extentOf(base("y")).left);
  assert.ok(isDecor(base("d", "decor")) && !isDecor(base("p")) && !isDecor(base("g", "group")));

  assert.ok(hallData.paintings.length > 0 && hallData.paintings.every(isDecor), "tableaux du hall");
  assert.ok(isDecor(hallData.fresco), "fresque des contributeurs");
  assert.ok(hallData.lecterns.every((l) => !isDecor(l)), "les pupitres restent focalisables");

  const sections = [{ id: "filiere:A", name: { fr: "A", en: "A" }, wall: "#ddd" }, { id: "direction", name: { fr: "D", en: "D" }, wall: "#ddd" }];
  const works = [
    { ...base("A/g", "group"), section: "filiere:A" },
    ...Array.from({ length: 9 }, (_, i) => ({ ...base(`A/p${i}`), section: "filiere:A" })),
    ...Array.from({ length: 7 }, (_, i) => ({ ...base(`D/p${i}`), section: "direction" })),
  ];
  const sansRole = artPool.map(({ role, ...rest }) => rest);
  assert.ok(sansRole.length > 0 && sansRole.every((w) => w.role === undefined));
  const rooms = planRooms(works, sections, 6, (slot) => sansRole[slot.length % sansRole.length]).flatMap((r) => r.artworks);
  const arts = rooms.filter((w) => w.id.includes("@"));
  assert.ok(arts.length >= 3 && arts.every(isDecor), "images de decor des salles");
  assert.ok(rooms.filter((w) => !w.id.includes("@")).every((w) => !isDecor(w)), "aucune personne marquee decor");
  ok("pas de focus sur le decor : images de decor, tableaux du hall, grande image et fresque sans etiquette ni selection (et sans masquer une personne derriere), personnes, photos de groupe et pupitres toujours focalisables, emprise symetrique sans etiquette");
}

{
  const crypto = await import("node:crypto");
  const artDir = path.join(PROJECT, "public", "art");
  const described = JSON.parse(fs.readFileSync(path.join(artDir, "oeuvres.json"), "utf8"));
  const onDisk = fs.readdirSync(artDir).filter((f) => f.endsWith(".webp")).sort();
  assert.ok(described.length >= 60, `pas assez d'oeuvres : ${described.length}`);
  assert.deepEqual(described.map((w) => w.file).sort(), onDisk, "oeuvres.json et le dossier ne decrivent pas les memes fichiers");
  assert.equal(new Set(described.map((w) => w.file)).size, described.length);
  assert.ok(described.every((w) => w.title && w.author));
  const hash = (file) => crypto.createHash("sha1").update(fs.readFileSync(file)).digest("hex");
  const artHashes = onDisk.map((f) => hash(path.join(artDir, f)));
  assert.equal(new Set(artHashes).size, onDisk.length, "deux fichiers du lot ont le meme contenu");
  for (const f of onDisk) {
    const size = fs.statSync(path.join(artDir, f)).size;
    assert.ok(size <= 250_000, `${f} pese ${size} octets`);
    assert.equal(fs.readFileSync(path.join(artDir, f)).subarray(8, 12).toString(), "WEBP");
  }
  const brandDir = path.join(PROJECT, "public", "brand");
  const brandHashes = fs.readdirSync(brandDir).filter((f) => f.endsWith(".webp")).map((f) => hash(path.join(brandDir, f)));
  assert.ok(!brandHashes.some((h) => artHashes.includes(h)), "une image du hall est aussi dans le lot des salles");
  const license = fs.readFileSync(path.join(artDir, "LICENSE.txt"), "utf8");
  assert.ok(/CC0/.test(license) && /pmilovanov\/hermitage-art/.test(license) && /domaine public/.test(license));
  assert.equal(artPool.length, described.length);
  assert.ok(artPool.every((w) => w.role === "decor" && w.image.startsWith("/b/art/") && w.width > 0 && w.height > 0));
  assert.equal(new Set(artPool.map((w) => w.image)).size, artPool.length);
  assert.deepEqual(await buildArtPool({ artDir: path.join(os.tmpdir(), "alhi-dossier-inexistant") }), []);
  ok("lot d'oeuvres : plus de 60 peintures WebP de moins de 250 Ko, sous licence CC0 creditee, decrites dans oeuvres.json, sans doublon de contenu, distinctes des images du hall");
}

{
  const person = (section, i) => ({ id: `${section}/p${i}`, texts: { fr: { title: `P${i}` }, en: { title: `P${i}` } }, section, width: 0.39, height: 0.52, image: "/p.jpg" });
  const makePeriod = (n) => {
    const sections = Array.from({ length: 4 + (n % 3) }, (_, i) => ({ id: `filiere:F${i}`, name: { fr: `F${i}`, en: `F${i}` }, wall: "#ddd" }));
    sections.push({ id: "direction", name: { fr: "Direction", en: "Administration" }, wall: "#ddd" });
    const artworks = [];
    sections.forEach((section, i) => {
      if (section.id.startsWith("filiere:")) artworks.push({ id: `${section.id}/g`, texts: { fr: { title: "G" }, en: { title: "G" } }, section: section.id, role: "group", width: 1.5, height: 1, image: "/g.jpg" });
      for (let k = 0; k < 4 + ((n + i * 3) % 14); k++) artworks.push(person(section.id, k));
    });
    return { id: `20${String(n).padStart(2, "0")}-20${String(n + 1).padStart(2, "0")}`, sections, artworks };
  };
  const periods = Array.from({ length: 30 }, (_, n) => makePeriod(n + 10));
  const pool = Array.from({ length: 120 }, (_, i) => ({ id: `art/s${i}`, texts: { fr: { title: `S${i}` }, en: { title: `S${i}` } }, section: "hall", image: `/art/s${i}.webp`, width: 1.2, height: 0.8, role: "decor" }));
  const perRoom = settings.visit.perRoom;
  const plansOf = (list, given) => list.map((period) => planRooms(period.artworks, period.sections, perRoom, supplyFor(period.id, given)));
  const given = allocateCatalogArt(pool, periods, perRoom);
  const plans = plansOf(periods, given);
  const decorOf = (planList) => planList.flat().flatMap((plan) => plan.artworks.filter((a) => a.id.includes("@")));
  const all = decorOf(plans);
  const roomsTotal = plans.flat().length;
  assert.ok(roomsTotal > pool.length * 2, `jeu trop petit : ${roomsTotal} salles pour ${pool.length} images`);
  assert.equal(new Set(all.map((a) => a.image)).size, all.length, "une image decorative apparait deux fois");
  assert.equal(all.length, pool.length, "le lot doit etre entierement distribue puis s'arreter");
  assert.equal(new Set(all.map((a) => a.id)).size, all.length);
  let first = -1;
  plans.forEach((periodPlans, i) => {
    const bare = periodPlans.filter((plan) => !plan.artworks.some((a) => a.id.includes("@"))).length;
    if (bare > 0 && first < 0) first = i;
    if (first >= 0 && i > first) assert.equal(bare, periodPlans.length, "une promotion plus recente a une image alors qu'une plus ancienne n'en a pas");
  });
  assert.ok(first > 0 && first < periods.length - 1, "les promotions recentes doivent rester sans image quand le lot est vide");
  assert.ok(plans[0].every((plan) => plan.artworks.some((a) => a.id.includes("@"))), "la premiere promotion est servie la premiere");
  assert.ok(plans.flat().every((plan) => plan.artworks.filter((a) => a.id.includes("@")).length <= 1));
  assert.deepEqual(plansOf(periods, allocateCatalogArt(pool, periods, perRoom)), plans);
  const fewer = periods.slice(0, 12);
  const sameStart = plansOf(fewer, allocateCatalogArt(pool, fewer, perRoom));
  assert.deepEqual(sameStart, plans.slice(0, 12), "ajouter une promotion a la fin ne doit rien changer aux precedentes");
  const empty = plansOf(periods.slice(0, 3), allocateCatalogArt([], periods, perRoom));
  assert.equal(decorOf(empty).length, 0, "lot vide : aucune image");
  assert.equal(allocateArt(pool, []).size, 0);
  const slots = Array.from({ length: 50 }, (_, i) => `s${i}`);
  const small = allocateArt(pool.slice(0, 10), slots);
  assert.equal(small.size, 10);
  assert.deepEqual([...small.keys()], slots.slice(0, 10));
  assert.equal(new Set([...small.values()].map((a) => a.id)).size, 10);
  assert.notDeepEqual([...allocateArt(pool, slots).values()].map((a) => a.id), pool.slice(0, 50).map((a) => a.id), "attribution dans l'ordre du lot : pas de melange");
  assert.ok(!hallData.paintings.some((h) => artPool.some((a) => a.image === h.image)), "une image du hall est aussi dans le lot des salles");
  assert.equal(new Set(hallData.paintings.map((h) => h.image)).size, hallData.paintings.length, "le hall repete une image");
  assert.equal(hallData.paintings.length, 4);
  ok("images a usage unique : 30 promotions et 120 images, aucune image deux fois, lot entierement distribue puis murs nus, promotions les plus anciennes servies d'abord, ajouter une promotion ne change pas les precedentes, lot vide sans image, deterministe, hall distinct des salles");
}

{
  const sharp = (await import("sharp")).default;
  const THREE = await import("three");
  const { createOutsideScene } = await load("src/museum/scene/outsideScene.ts");
  const doorH = settings.rooms.door.height;
  const thickness = settings.rooms.wallThickness;
  for (const n of [0, 1, 4, 12, 30]) {
    const hall = planHall(hallInput(n));
    const glass = hall.openings.filter((o) => o.glass);
    assert.equal(glass.length, 1);
    assert.equal(glass[0].wall, "sud");
    near(glass[0].offset, 0);
    near(hall.bounds.west + hall.bounds.east, 0);
    const plan = planOutside({ bounds: hall.bounds, doorX: 0, doorWidth, wallThickness: thickness, wallHeight: settings.rooms.height });
    const south = hall.bounds.south;
    assert.ok(plan.frontZ >= south + thickness - 1e-9, "le parvis commence apres le mur sud");
    const rects = itemRects(plan);
    rects.forEach((r, i) => assert.ok(r.minZ >= plan.frontZ - 1e-9, `${plan.items[i].model} entre dans le hall`));
    for (const box of plan.boxes) assert.ok(box.min[2] >= plan.frontZ - 1e-9, `${box.name} entre dans le hall`);
    assert.ok(plan.sign.z > plan.frontZ + 10 && plan.sign.text === SCHOOL_NAME);
    assert.ok(plan.sign.y - plan.sign.height / 2 > 2.2 && plan.sign.y + plan.sign.height / 2 < 4.2);
    near(plan.grass.minZ, plan.frontZ);
    assert.ok(plan.grass.maxZ - plan.grass.minZ >= GROUND_RADIUS - 1e-9);
    assert.ok(plan.plaza.minZ >= plan.frontZ + LANDING_DEPTH + STEP_COUNT * STEP_DEPTH - 1e-9);
    assert.ok(plan.road.minZ > plan.plaza.maxZ - 3 && plan.road.minZ > plan.sign.z);
    for (const r of [plan.plaza, plan.grass, plan.road]) near(r.minX + r.maxX, 0);
    near(plan.sign.x, 0);

    const mirrored = plan.items.filter((i) => Math.abs(i.x) > 0.01 && !i.model.startsWith("arbre-moyen") && i.model !== "arbre-grand");
    for (const item of mirrored) assert.ok(plan.items.some((o) => o.model === item.model && Math.abs(o.x + item.x) < 1e-9 && Math.abs(o.z - item.z) < 1e-9), `${item.model} sans pendant de l'autre cote de la porte`);
    const centred = plan.items.filter((i) => Math.abs(i.x) <= 0.01);
    assert.ok(centred.every((i) => i.model === "fontaine"));
    assert.ok(plan.items.filter((i) => i.model === "arbre-grand" || i.model === "arbre-moyen").every((i) => Math.abs(i.x) >= 11), "les grands arbres restent de part et d'autre de l'allee");

    const corridor = { minX: -(doorWidth / 2 + 0.05), maxX: doorWidth / 2 + 0.05, minZ: plan.frontZ, maxZ: plan.frontZ + NEAR_FIELD };
    rects.forEach((r, i) => assert.ok(!overlaps(r, corridor), `${plan.items[i].model} bouche la vue depuis la porte`));
    for (const box of plan.boxes) {
      const inCorridor = box.min[0] < corridor.maxX && box.max[0] > corridor.minX && box.min[2] < corridor.maxZ;
      if (inCorridor && box.max[1] > 0) assert.ok(box.min[1] >= doorH + 0.3, `${box.name} coupe la vue (${box.min[1]})`);
    }

    for (const [i, a] of rects.entries()) for (const [j, b] of rects.entries()) if (j > i) assert.ok(!overlaps(a, b, -0.01) || plan.items[i].elevation !== plan.items[j].elevation, `${plan.items[i].model} chevauche ${plan.items[j].model}`);
    plan.items.forEach((item, i) => {
      assert.ok(DECOR[item.model], item.model);
      assert.ok([0, PLAZA_Y, GRASS_Y].includes(item.elevation));
      if (item.elevation === 0) assert.ok(rects[i].minX >= -3.4 && rects[i].maxX <= 3.4 && rects[i].maxZ <= plan.frontZ + LANDING_DEPTH + 1e-9, `${item.model} flotte au-dessus du palier`);
      const k = item.height / DECOR[item.model].height;
      assert.ok(k > 0.4 && k < 3.5, `${item.model}: echelle ${k}`);
      assert.equal(item.mount, "floor");
    });
    assert.ok(plan.items.length >= 20 && plan.items.length <= 60, `${plan.items.length} objets`);
    assert.deepEqual(planOutside({ bounds: hall.bounds, doorX: 0, doorWidth, wallThickness: thickness, wallHeight: settings.rooms.height }), plan);
    assert.deepEqual(JSON.parse(JSON.stringify(plan)), plan);
  }

  const hall = planHall(hallInput(3));
  const plan = planOutside({ bounds: hall.bounds, doorX: 0, doorWidth, wallThickness: thickness, wallHeight: settings.rooms.height });
  const shifted = planOutside({ bounds: { west: 40, east: 60, north: -10, south: 8 }, doorX: 50, doorWidth, wallThickness: thickness, wallHeight: settings.rooms.height });
  assert.equal(shifted.items.length, plan.items.length);
  shifted.items.forEach((item, i) => { near(item.x - 50, plan.items[i].x); near(item.z - shifted.frontZ, plan.items[i].z - plan.frontZ); });

  const landing = plan.boxes.find((b) => b.name === "palier");
  near(landing.max[1], 0, 0.02);
  assert.ok(landing.max[1] <= 0);
  const steps = plan.boxes.filter((b) => b.name.startsWith("marche-")).sort((a, b) => a.min[2] - b.min[2]);
  assert.equal(steps.length, STEP_COUNT);
  let previousTop = landing.max[1];
  let previousZ = landing.max[2];
  for (const step of steps) {
    assert.ok(previousTop - step.max[1] > 0 && previousTop - step.max[1] <= STEP_RISE + 0.02, "marche trop haute ou plate");
    near(step.min[2], previousZ, 1e-9);
    assert.ok(step.min[0] <= -3 && step.max[0] >= 3);
    previousTop = step.max[1];
    previousZ = step.max[2];
  }
  assert.ok(Math.abs(previousTop - PLAZA_Y) <= 0.05, "la derniere marche doit arriver au niveau du parvis");
  assert.ok(STEP_RISE <= 0.18 && STEP_DEPTH >= 0.3);

  const used = new Set(plan.items.map((i) => i.model));
  const weight = [...used].reduce((sum, m) => sum + fs.statSync(path.join(PROJECT, "public", "models", DECOR[m].file)).size, 0);
  assert.ok(weight < 1_100_000, `assets du parvis : ${weight} octets`);
  assert.ok([...used].every((m) => fs.statSync(path.join(PROJECT, "public", "models", DECOR[m].file)).size < 200_000));

  const prairie = await sharp(path.join(PROJECT, "public", "outside", OUTSIDE_FILE)).raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = prairie.info;
  const rgb = [0, 0, 0];
  let count = 0;
  for (let y = Math.floor(height * 0.52); y < Math.floor(height * 0.62); y++) for (let x = 0; x < width; x += 8) { for (let c = 0; c < 3; c++) rgb[c] += prairie.data[(y * width + x) * channels + c]; count++; }
  const ground = [(OUTSIDE.ground >> 16) & 255, (OUTSIDE.ground >> 8) & 255, OUTSIDE.ground & 255];
  rgb.forEach((v, c) => assert.ok(Math.abs(v / count - ground[c]) <= 30, `le sol ne se raccorde pas a l'horizon du panorama (canal ${c} : ${Math.round(v / count)} contre ${ground[c]})`));
  assert.ok(OUTSIDE.radius > GROUND_RADIUS, "le sol doit rester dans la sphere du ciel");
  const sunDir = sunAngle(OUTSIDE.sunU, OUTSIDE.yaw);
  assert.ok(Math.abs(sunDir) < 60);

  const environment = new THREE.Texture();
  const scene = createOutsideScene({ ...plan, items: [] }, { modelsBase: "/m", environment });
  const names = [];
  scene.group.traverse((o) => { if (o.isMesh) names.push(o.name); });
  for (const name of ["palier", "marche-0", "marche-2", "poteau-nord", "poteau-sud", "panneau"]) assert.ok(names.includes(name), `${name} absent de la scene`);
  assert.equal(names.length, plan.boxes.length + 3 + 2 + 1);
  const parent = new THREE.Group();
  parent.add(scene.group);
  scene.dispose();
  assert.equal(scene.group.parent, null, "le parvis doit se detacher de la salle");
  scene.dispose();
  ok("dehors : parvis en vraie 3D au sud de la porte vitree (palier, trois marches de 16 cm, parvis dalle, fontaine, lampadaires, bancs, arbres, cloture, portail avec le nom de l'ecole, route), aligne sur la porte, rien dans le hall, vue depuis la porte degagee, sol raccorde a l'horizon du panorama, assets legers, libere avec la salle");
}

{
  const files = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(ts|css|mjs)$/.test(e.name)) files.push(p);
  });
  walk(path.join(PROJECT, "src", "museum"));
  const offenders = files.filter((f) => /^\s*(\/\/|\/\*|\*)/m.test(fs.readFileSync(f, "utf8").replace(/^#!.*\n/, "")));
  assert.deepEqual(offenders, []);
  ok("aucun commentaire dans le code du musee");
}

console.log(`\nTous les tests passent (${checks} groupes de verifications).`);
