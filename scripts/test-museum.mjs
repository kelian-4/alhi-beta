#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { buildMuseumCatalog, buildPeriodCatalog, fitBox, FRAME_BOX, WALL_COLORS } from "../src/lib/museum-data.mjs";
import { filiereLabelEn } from "../src/lib/labels.mjs";
import { chunkEvenly } from "../src/museum/rooms/chunk.ts";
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
