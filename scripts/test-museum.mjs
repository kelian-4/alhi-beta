#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { BRAND_PAINTINGS, LECTERN_PAGE, LECTERNS, buildHallCatalog, buildMuseumCatalog, buildPeriodCatalog, fitBox, FRAME_BOX, WALL_COLORS } from "../src/lib/museum-data.mjs";
import { filiereLabelEn } from "../src/lib/labels.mjs";
import { chunkEvenly } from "../src/museum/rooms/chunk.ts";
import { DECOR } from "../src/museum/data/decor.ts";
import { layoutPage, wrapWords } from "../src/museum/artworks/pageLayout.ts";
import { LECTERN_RADIUS, LECTERN_SPACING, planLecterns } from "../src/museum/rooms/lecternPlan.ts";
import { DOOR_SPACING, HALL_MIN_DEPTH, HALL_MIN_WIDTH, doorSpawn, hallSpawn, planHall } from "../src/museum/rooms/hallPlan.ts";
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

{
  const art = (id, width, height = 0.6) => ({ id, texts: { fr: { title: id }, en: { title: id } }, section: "hall", width, height });
  const input = (doorCount, paintings) => ({
    doors: Array.from({ length: doorCount }, (_, i) => ({ id: `promo:${2025 + i}`, label: `${2025 + i}` })),
    paintings,
    lecterns: [art("l1", 0.64), art("l2", 0.64), art("l3", 0.64), art("l4", 0.64)],
    footprint: (a) => a.width + 0.9,
    extent: (a) => ({ left: a.width / 2 + 0.05, right: a.width / 2 + 0.9 }),
    centerHeight: (a) => (a.id.startsWith("tall") ? null : 1.55),
    minGap: 0.5,
    barrierDistance: 0.9,
  });
  const works = [art("a", 1.7), art("b", 1.7), art("c", 0.8, 1.1), art("d", 1.7), art("e", 1.2)];

  for (const n of [0, 1, 2, 6, 7, 12, 30]) {
    const hall = planHall(input(n, works));
    assert.equal(hall.openings.length, n);
    assert.equal(new Set(hall.openings.map((o) => o.id)).size, n);
    assert.ok(hall.openings.every((o) => o.wall === "nord" && o.leaf === true));
    hall.openings.forEach((o, i) => i > 0 && near(o.offset - hall.openings[i - 1].offset, DOOR_SPACING));
    if (n > 0) near(hall.openings[0].offset, -hall.openings.at(-1).offset);
    assert.deepEqual(Object.keys(hall.labels), hall.openings.map((o) => o.id));
    const width = hall.bounds.east - hall.bounds.west;
    const depth = hall.bounds.south - hall.bounds.north;
    assert.ok(width >= HALL_MIN_WIDTH && depth >= HALL_MIN_DEPTH);
    assert.ok(hall.openings.every((o) => Math.abs(o.offset) + 0.6 < width / 2));
    near(hall.bounds.west, -hall.bounds.east);
    near(hall.layout.width, width);
    near(hall.layout.depth, depth);
  }
  assert.ok(planHall(input(12, works)).layout.width >= 12 * DOOR_SPACING);
  ok("hall : une porte par promotion, centrees et espacees, ids uniques, hall qui s'agrandit (0 a 30 promotions)");

  const hall = planHall(input(3, works));
  assert.deepEqual(hall.layout.placed.map((p) => p.artwork.id).sort(), ["a", "b", "c", "d", "e"]);
  assert.ok(hall.layout.placed.every((p) => p.wall !== "nord" && p.centerHeight === 1.55));
  for (const wall of ["sud", "ovest", "est"]) {
    const length = wall === "sud" ? hall.layout.width : hall.layout.depth;
    const items = hall.layout.placed.filter((p) => p.wall === wall).sort((x, y) => x.position - y.position);
    items.forEach((p, i) => {
      const left = p.position - (p.artwork.width / 2 + 0.05);
      const right = p.position + (p.artwork.width / 2 + 0.9);
      assert.ok(left >= -length / 2 + 0.5 - 1e-9 && right <= length / 2 - 0.5 + 1e-9, `${wall}: hors du mur`);
      if (i > 0) {
        const prev = items[i - 1];
        assert.ok(left - (prev.position + (prev.artwork.width / 2 + 0.9)) >= 0.5 - 1e-9, `${wall}: tableaux trop proches`);
      }
    });
  }
  assert.deepEqual(hall.layout.artWalls.sort(), [...new Set(hall.layout.placed.map((p) => p.wall))].sort());
  assert.ok(!hall.layout.artWalls.includes("nord"));
  ok("hall : chaque tableau accroche une fois, jamais sur le mur des portes, dans les murs, espaces d'au moins l'ecart minimal");

  const withTall = planHall(input(2, [...works, art("tall-1", 1)]));
  assert.equal(withTall.layout.placed.length, 5);
  assert.deepEqual(planHall(input(3, works)), planHall(input(3, works)));
  const none = planHall(input(2, []));
  assert.deepEqual({ p: none.layout.placed, w: none.layout.artWalls }, { p: [], w: [] });
  assert.equal(planHall(input(0, works)).openings.length, 0);
  ok("hall : tableau sans hauteur d'accroche ignore, resultat deterministe, hall sans tableau ou sans porte");

  const spawn = hallSpawn(hall);
  assert.ok(spawn.z < hall.bounds.south && spawn.z > hall.bounds.north && spawn.lookZ === hall.bounds.north);
  const id = hall.openings[1].id;
  const back = doorSpawn(hall, id);
  near(back.x, hall.openings[1].offset);
  assert.ok(back.z > hall.bounds.north && back.z < hall.bounds.south && back.lookZ === hall.bounds.south && back.lookX === back.x);
  assert.equal(doorSpawn(hall, "inconnue").x, 0);
  ok("hall : arrivee face aux portes, retour devant la porte d'ou l'on vient, regard vers l'interieur du hall");

  const catalogHall = await buildHallCatalog({ base: "/b" });
  assert.equal(catalogHall.paintings.length, BRAND_PAINTINGS.length);
  assert.equal(new Set(catalogHall.paintings.map((p) => p.id)).size, BRAND_PAINTINGS.length);
  for (const [i, p] of catalogHall.paintings.entries()) {
    assert.equal(p.section, "hall");
    assert.equal(p.image, `/b/brand/${BRAND_PAINTINGS[i].file}`);
    assert.ok(p.width <= 1.7 + 1e-9 && p.height <= 1.1 + 1e-9, `tableau trop grand : ${p.width} x ${p.height}`);
    const meta = await sharp(path.join(PROJECT, "public", "brand", BRAND_PAINTINGS[i].file)).metadata();
    near(p.width / p.height, meta.width / meta.height, 0.01);
    assert.ok(p.texts.fr.title && p.texts.en.title && p.texts.fr.title !== "" );
  }
  const portrait = catalogHall.paintings.find((p) => p.id === "hall/communaute");
  assert.ok(portrait.height > portrait.width);
  assert.deepEqual(JSON.parse(JSON.stringify(catalogHall)), catalogHall);
  const whole = await buildMuseumCatalog({ root: path.join(PROJECT, "fixtures"), base: "/b" });
  assert.equal(whole.hall.paintings.length, BRAND_PAINTINGS.length);
  ok("tableaux du hall : une image de statue par tableau, vrai format (dont le portrait), titres francais et anglais, JSON sans perte");
}

{
  const art = (id, width) => ({ id, texts: { fr: { title: id }, en: { title: id } }, section: "hall", width, height: 0.6 });
  const works = [art("a", 1.7), art("b", 1.7), art("c", 0.8), art("d", 1.7), art("e", 1.2)];
  const build = (n) =>
    planHall({
      doors: Array.from({ length: n }, (_, i) => ({ id: `promo:${i}`, label: `${i}` })),
      paintings: works,
      lecterns: [art("l1", 0.64), art("l2", 0.64), art("l3", 0.64), art("l4", 0.64)],
      footprint: (a) => a.width + 0.9,
      extent: (a) => ({ left: a.width / 2 + 0.05, right: a.width / 2 + 0.9 }),
      centerHeight: () => 1.55,
      minGap: 0.5,
      barrierDistance: 0.9,
    });
  const count = (items, prefix) => items.filter((i) => i.model.startsWith(prefix)).length;

  for (const n of [0, 1, 2, 3, 6, 7, 12, 30]) {
    const hall = build(n);
    const { decor, bounds } = hall;
    assert.equal(count(decor, "statue"), 2);
    assert.equal(count(decor, "buste"), 2);
    assert.equal(count(decor, "amphore"), 2);
    assert.equal(count(decor, "plante"), Math.max(0, n - 1));
    assert.ok(decor.every((i) => DECOR[i.model]));
    for (const item of decor) {
      assert.ok(item.x - item.radius >= bounds.west && item.x + item.radius <= bounds.east, `${item.model}: hors du hall (x)`);
      assert.ok(item.z - item.radius >= bounds.north && item.z + item.radius <= bounds.south, `${item.model}: hors du hall (z)`);
      assert.ok(item.height > 0 && item.radius > 0 && item.plinth >= 0);
    }
    for (const [i, a] of decor.entries()) {
      for (const b of decor.slice(i + 1)) {
        assert.ok(Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) >= a.radius + b.radius - 1e-9, `${a.model} chevauche ${b.model} (n=${n})`);
      }
    }
    for (const item of decor) {
      for (const door of hall.openings) {
        if (item.z - item.radius < bounds.north + 1.8) {
          assert.ok(Math.abs(item.x - door.offset) >= item.radius + 0.6 + 0.15, `${item.model} gene la porte ${door.id} (n=${n})`);
        }
      }
    }
    for (const item of decor) {
      const gap = 0.9 + 0.4;
      if (hall.layout.artWalls.includes("sud")) assert.ok(item.z + item.radius <= bounds.south - gap, `${item.model}: dans le cordon sud`);
      if (hall.layout.artWalls.includes("ovest")) assert.ok(item.x - item.radius >= bounds.west + gap, `${item.model}: dans le cordon ouest`);
      if (hall.layout.artWalls.includes("est")) assert.ok(item.x + item.radius <= bounds.east - gap, `${item.model}: dans le cordon est`);
    }
  }
  ok("decor : 2 statues, 2 bustes, 2 amphores, une plante entre deux portes ; dans le hall, sans chevauchement, hors des portes et des cordons (0 a 30 promotions)");

  const hall = build(3);
  const front = (i) => [Math.sin(i.rotY), Math.cos(i.rotY)];
  for (const item of hall.decor.filter((i) => /^(statue|buste|plante)/.test(i.model))) {
    const toward = [0 - item.x, hall.bounds.south - item.z];
    const len = Math.hypot(...toward);
    const dot = (front(item)[0] * toward[0] + front(item)[1] * toward[1]) / len;
    assert.ok(dot > 0.85, `${item.model} ne regarde pas vers le hall (${dot.toFixed(2)})`);
  }
  assert.deepEqual(build(3).decor, build(3).decor);
  assert.deepEqual(JSON.parse(JSON.stringify(hall.decor)), hall.decor);
  const left = hall.decor.find((i) => i.model === "statue-grecque-1");
  const right = hall.decor.find((i) => i.model === "statue-grecque-2");
  near(left.x, -right.x, 0.5);
  assert.ok(left.x < 0 && right.x > 0);
  ok("decor : statues, bustes et plantes tournes vers l'interieur du hall, deterministe, symetrique, JSON sans perte");

  const MODELS_DIR = path.join(PROJECT, "public", "models");
  const wanted = new Set(Object.values(DECOR).map((m) => m.file));
  const present = new Set(fs.readdirSync(MODELS_DIR).filter((f) => f.endsWith(".glb")));
  assert.deepEqual([...present].sort(), [...wanted].sort());
  const license = fs.readFileSync(path.join(MODELS_DIR, "LICENSE.txt"), "utf8");
  assert.ok(/CC0/.test(license));
  let total = 0;
  for (const file of wanted) {
    const bytes = fs.readFileSync(path.join(MODELS_DIR, file));
    total += bytes.length;
    assert.equal(bytes.subarray(0, 4).toString(), "glTF", `${file}: pas un GLB`);
    assert.ok(bytes.length < 200_000, `${file}: trop lourd (${bytes.length})`);
    const jsonLength = bytes.readUInt32LE(12);
    const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString());
    assert.ok(!(gltf.nodes ?? []).some((n) => /collider/i.test(n.name ?? "")), `${file}: maillage de collision present`);
    assert.ok((gltf.images ?? []).every((img) => img.mimeType === "image/webp"), `${file}: texture non WebP`);
    assert.ok((gltf.meshes ?? []).length >= 1);
    assert.ok(license.includes(file.replace(".glb", "")), `${file}: absent du fichier de licence`);
  }
  assert.ok(total < 800_000, `modeles trop lourds : ${total}`);
  ok("modeles 3D : chaque fichier du catalogue present et inversement, GLB valides, legers, sans maillage de collision, textures WebP, cites dans la licence CC0");
}

{
  const art = (id, width) => ({ id, texts: { fr: { title: id }, en: { title: id } }, section: "hall", width, height: 0.45 });
  const build = (n, count = 4) =>
    planHall({
      doors: Array.from({ length: n }, (_, i) => ({ id: `promo:${i}`, label: `${i}` })),
      paintings: [art("a", 1.7), art("b", 1.7), art("c", 0.8)],
      lecterns: Array.from({ length: count }, (_, i) => art(`l${i}`, 0.64)),
      footprint: (a) => a.width + 0.9,
      extent: (a) => ({ left: a.width / 2 + 0.05, right: a.width / 2 + 0.9 }),
      centerHeight: () => 1.55,
      minGap: 0.5,
      barrierDistance: 0.9,
    });

  for (const n of [0, 1, 3, 7, 12, 30]) {
    for (const count of [0, 1, 4, 6]) {
      const hall = build(n, count);
      const { lecterns, bounds, decor } = hall;
      assert.equal(lecterns.length, count);
      assert.deepEqual(lecterns.map((l) => l.artwork.id), Array.from({ length: count }, (_, i) => `l${i}`));
      for (const [i, a] of lecterns.entries()) {
        assert.ok(a.x - a.radius >= bounds.west && a.x + a.radius <= bounds.east && a.z - a.radius >= bounds.north && a.z + a.radius <= bounds.south);
        assert.ok(a.z + a.radius <= bounds.south - 0.9 - 0.4, "pupitre dans le cordon sud");
        for (const b of lecterns.slice(i + 1)) assert.ok(Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) >= a.radius + b.radius - 1e-9, "pupitres qui se chevauchent");
        for (const d of decor) assert.ok(Math.max(Math.abs(a.x - d.x), Math.abs(a.z - d.z)) >= a.radius + d.radius - 1e-9, `pupitre contre ${d.model} (n=${n}, ${count})`);
        assert.ok(Math.abs(a.rotY) < 1e-9);
      }
      if (count > 1) {
        near(lecterns[0].x, -lecterns.at(-1).x);
        near(lecterns[1].x - lecterns[0].x, LECTERN_SPACING);
      }
    }
  }
  assert.equal(LECTERN_RADIUS, planLecterns({ west: -8, east: 8, north: -6, south: 6 }, 1)[0].radius);
  assert.deepEqual(JSON.parse(JSON.stringify(build(3).lecterns)), build(3).lecterns);
  ok("pupitres : alignes, symetriques et espaces, dans le hall et hors du cordon, sans chevaucher ni les autres, ni les statues, bustes, amphores et plantes (0 a 30 promotions, 0 a 6 pupitres)");

  const PAGE = { width: 1400, height: Math.round((1400 * LECTERN_PAGE.height) / LECTERN_PAGE.width), margin: 80 };
  const measure = (text, size) => text.length * size * 0.58;
  for (const lang of ["fr", "en"]) {
    for (const lectern of LECTERNS) {
      const paragraphs = lectern.paragraphs[lang];
      const result = layoutPage({ author: lectern.author[lang], title: lectern.title[lang], paragraphs }, PAGE, measure);
      assert.ok(result.fits, `${lectern.id}/${lang}: le texte ne tient pas sur la page`);
      assert.ok(result.bodySize >= 26, `${lectern.id}/${lang}: texte trop petit (${result.bodySize})`);
      const body = result.lines.filter((l) => l.kind === "body");
      const titles = result.lines.filter((l) => l.kind === "title");
      assert.equal(body.map((l) => l.text).join(" ").replace(/\s+/g, " "), paragraphs.join(" ").replace(/\s+/g, " "), `${lectern.id}/${lang}: texte perdu ou modifie`);
      assert.equal(titles.map((l) => l.text).join(" "), lectern.title[lang]);
      assert.ok(titles.length <= 3);
      for (const line of result.lines) {
        assert.ok(line.text.length > 0 && line.x >= PAGE.margin && line.y <= PAGE.height - PAGE.margin + 1e-9, `${lectern.id}/${lang}: ligne hors page`);
        assert.ok(measure(line.text, line.size) <= PAGE.width - 2 * PAGE.margin + 1e-9, `${lectern.id}/${lang}: ligne trop large`);
      }
      const ys = result.lines.map((l) => l.y);
      assert.deepEqual([...ys].sort((a, b) => a - b), ys);
    }
  }
  ok("pupitres : chaque texte, francais et anglais, tient entierement sur la page sans rien perdre, lignes dans les marges, police lisible");

  const long = "mot ".repeat(1500).trim();
  const overflow = layoutPage({ title: "Titre", paragraphs: [long] }, PAGE, measure);
  assert.equal(overflow.fits, false);
  assert.equal(overflow.bodySize, 22);
  assert.deepEqual(wrapWords("", 500, 20, "body", measure), []);
  assert.deepEqual(wrapWords("unmotvraimenttreslongquidepasselalargeur", 100, 20, "body", measure), ["unmotvraimenttreslongquidepasselalargeur"]);
  const noAuthor = layoutPage({ title: "Seul", paragraphs: [] }, PAGE, measure);
  assert.ok(noAuthor.fits && noAuthor.lines.every((l) => l.kind === "title"));
  ok("pupitres : un texte trop long est signale (jamais coupe en silence), un mot plus large que la page reste entier, page sans auteur ni texte");

  const whole = await buildHallCatalog({ base: "/b" });
  assert.equal(whole.lecterns.length, LECTERNS.length);
  assert.equal(new Set(whole.lecterns.map((l) => l.id)).size, LECTERNS.length);
  assert.ok(whole.lecterns.every((l) => l.width === LECTERN_PAGE.width && l.height === LECTERN_PAGE.height && !("image" in l) && l.section === "hall"));
  assert.deepEqual(whole.lecterns.map((l) => l.texts.fr.description.split("\n\n").length), [2, 1, 4, 1]);
  assert.deepEqual(whole.lecterns.map((l) => l.texts.en.description.split("\n\n").length), [2, 1, 4, 1]);
  assert.ok(whole.lecterns.every((l) => l.texts.fr.title && l.texts.en.title && l.texts.fr.author && l.texts.en.author));
  assert.ok(whole.lecterns[2].texts.fr.description.includes("trombinoscope"));
  assert.ok(whole.lecterns[1].texts.fr.description.includes("2024"));
  for (const lectern of LECTERNS) {
    assert.equal(lectern.paragraphs.fr.length, lectern.paragraphs.en.length, `${lectern.id}: nombre de paragraphes different`);
    lectern.paragraphs.fr.forEach((fr, i) => {
      const en = lectern.paragraphs.en[i];
      assert.ok(/[.:]$/.test(fr) && /[.:]$/.test(en), `${lectern.id} #${i}: paragraphe qui ne finit pas proprement`);
      const ratio = en.length / fr.length;
      assert.ok(ratio > 0.78 && ratio < 1.1, `${lectern.id} #${i}: traduction de longueur suspecte (${ratio.toFixed(2)})`);
    });
    assert.ok(lectern.title.fr.length > 0 && lectern.title.en.length > 0 && !/[.,;:]$/.test(lectern.title.en));
  }
  assert.deepEqual(JSON.parse(JSON.stringify(whole)), whole);
  assert.equal(whole.modelsBase, "/b/models");
  ok("pupitres : quatre textes de l'ancienne page d'accueil, sans image, 2/1/4/1 paragraphes dans les deux langues, JSON sans perte");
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
