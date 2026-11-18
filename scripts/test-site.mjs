#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.env.ARCHIVE_DATA_ROOT ??= path.join(PROJECT, "fixtures");
const { loadPeriods, loadPeriodData } = await import("../src/lib/data.mjs");
const { normalize, peopleOf, buildSearchIndex, searchIndex, SEARCH_LIMIT, SEARCH_MIN } = await import("../src/lib/people-index.mjs");

let checks = 0;
const ok = (message) => {
  checks++;
  console.log(`  OK  ${message}`);
};

{
  assert.equal(normalize("Élodie NGÔ"), "elodie ngo");
  assert.equal(normalize("ÀÉÎÕÜ Çé"), "aeiou ce");
  assert.equal(normalize(undefined), "");
  assert.equal(normalize(null), "");
  ok("recherche : accents et casse ignorés");
}

const periods = loadPeriods();
assert.ok(periods.length >= 2, "les jeux de test doivent contenir au moins deux promotions");
const loaded = periods.map((id) => ({ id, data: loadPeriodData(id) }));

{
  for (const { id, data } of loaded) {
    const people = peopleOf(data);
    const expected = data.filiereGroups.reduce((n, g) => n + g.students.length, 0) + data.admins.length;
    assert.equal(people.length, expected, `${id} : une personne manque ou est en trop`);
    assert.deepEqual(people.map((p) => p.index), people.map((_, i) => i));
    assert.equal(new Set(people.map((p) => p.anchor)).size, people.length, `${id} : ancres en double`);
    assert.ok(people.every((p) => p.anchor === `personne-${p.index}` && p.nom && p.ref && p.haystack === normalize(`${p.nom} ${p.detail}`)));
    const firstAdmin = people.findIndex((p) => p.kind === "direction");
    if (firstAdmin >= 0) assert.ok(people.slice(firstAdmin).every((p) => p.kind === "direction"), "la direction vient après les étudiants");
    assert.equal(peopleOf(data).map((p) => p.anchor).join(), people.map((p) => p.anchor).join(), "ancres stables");
  }
  const sample = { filiereGroups: [{ filiere: "Prepa_Business_1", students: [{ Prenom: " Awa ", Nom: "Diallo " }, { Prenom: "", Nom: "" }] }], admins: [{ Prenom: "Marie", Nom: "Ngô", Poste: " Directrice " }] };
  const people = peopleOf(sample);
  assert.deepEqual(people.map((p) => [p.nom, p.detail, p.kind]), [["Awa Diallo", "Prepa Business · 1ère année", "etudiant"], ["Marie Ngô", "Directrice", "direction"]]);
  ok("personnes : une entrée par personne, ancres uniques et stables, noms nettoyés, entrées vides ignorées, direction après les étudiants");
}

{
  const index = buildSearchIndex(loaded);
  assert.equal(index.length, loaded.reduce((n, { data }) => n + peopleOf(data).length, 0));
  assert.ok(index.every((e) => e.p && e.a && e.n && typeof e.h === "string" && !("ref" in e)));
  assert.deepEqual(JSON.parse(JSON.stringify(index)), index);
  const first = index[0];
  const hit = searchIndex(index, first.n.toUpperCase());
  assert.ok(hit.some((e) => e.p === first.p && e.a === first.a), "retrouver une personne par son nom en majuscules");
  const accented = [{ p: "x", a: "a", n: "Élodie", d: "", k: "etudiant", h: normalize("Élodie") }];
  assert.equal(searchIndex(accented, "elodie").length, 1);
  assert.equal(searchIndex(accented, "ÉLODIE").length, 1);
  assert.equal(searchIndex(index, "e").length, 0);
  assert.equal(searchIndex(index, " ").length, 0);
  assert.equal(searchIndex(index, "zzzzzz").length, 0);
  assert.equal(SEARCH_MIN, 2);
  const many = Array.from({ length: 40 }, (_, i) => ({ p: "x", a: `a${i}`, n: `Marc ${i}`, d: "", k: "etudiant", h: normalize(`Marc ${i}`) }));
  assert.equal(searchIndex(many, "marc").length, SEARCH_LIMIT);
  ok("recherche globale : par nom sans accents ni casse, deux caractères au moins, douze résultats au plus");
}

const dist = path.join(PROJECT, "dist");
assert.ok(fs.existsSync(path.join(dist, "index.html")), "dist/ est absent : lance d'abord npm run build");
const page = (...parts) => fs.readFileSync(path.join(dist, ...parts, "index.html"), "utf8");
const BASE = "/alhi-beta";

const scriptWeight = (html) => {
  const seen = new Set();
  let total = 0;
  const visit = (file) => {
    if (seen.has(file) || !fs.existsSync(file)) return;
    seen.add(file);
    const code = fs.readFileSync(file, "utf8");
    total += Buffer.byteLength(code);
    for (const m of code.matchAll(/(?:from|import)\s*["'](\.\/[^"']+\.js)["']/g)) visit(path.join(path.dirname(file), m[1]));
  };
  const toFile = (src) => path.join(dist, src.replace(BASE, ""));
  for (const m of html.matchAll(/src="([^"]+\.js)"/g)) visit(toFile(m[1]));
  for (const m of html.matchAll(/import\s*["']([^"']+\.js)["']/g)) visit(toFile(m[1]));
  return { total, files: seen };
};

{
  const login = page();
  const scripts = [...login.matchAll(/<script[^>]*>(.*?)<\/script>/gs)].map((m) => m[1]).join("\n");
  assert.ok(scripts.includes("/accueil") && !scripts.includes("/museum"), "la connexion mène à l'accueil et non au musée");
  ok("connexion : redirige vers l'accueil");
}

{
  const home = page("accueil");
  for (const id of periods) {
    assert.ok(home.includes(`href="${BASE}/livre/${id}"`), `accueil : livre de ${id}`);
    assert.ok(home.includes(`href="${BASE}/promo/${id}"`), `accueil : liste de ${id}`);
  }
  assert.ok(home.includes(`href="${BASE}/museum"`) && home.includes("Visite virtuelle"));
  assert.ok(home.includes(`href="${BASE}/cours"`));
  assert.ok(/<label for="home-search">/.test(home) && /aria-live="polite"/.test(home), "recherche accessible");
  const json = /<script id="people-index" type="application\/json">(.*?)<\/script>/s.exec(home);
  assert.ok(json, "index de recherche absent");
  assert.ok(!json[1].includes("<"), "le JSON ne doit pas contenir de < brut");
  assert.equal(JSON.parse(json[1]).length, buildSearchIndex(loaded).length);
  assert.ok(home.indexOf("Ouvrir le livre") < home.indexOf("Voir la liste"), "le livre passe avant la liste");
  const pos = periods.map((id) => home.indexOf(`/livre/${id}`));
  assert.deepEqual([...pos].sort((a, b) => b - a), pos, "promotions les plus récentes d'abord");
  for (const nav of ["Accueil", "Cours", "Visite 3D"]) assert.ok(home.includes(`>${nav}</a>`), `navigation : ${nav}`);
  ok("accueil : une carte par promotion avec le livre en premier, liste, cours et visite 3D, recherche accessible, index complet et échappé, récentes d'abord");
}

{
  for (const { id, data } of loaded) {
    const html = page("promo", id);
    const people = peopleOf(data);
    assert.equal((html.match(/data-h="/g) ?? []).length, people.length, `${id} : une fiche par personne`);
    for (const p of people) assert.ok(html.includes(`id="${p.anchor}"`), `${id} : ancre ${p.anchor}`);
    assert.ok(html.includes('id="recherche"') && html.includes(`href="${BASE}/livre/${id}"`) && html.includes(`href="${BASE}/accueil"`));
    for (const img of html.match(/<img [^>]*student[^>]*>/g) ?? []) assert.ok(/loading="lazy"/.test(img));
    const photos = html.match(/<img [^>]*\/data\/[^>]*>/g) ?? [];
    assert.ok(photos.every((img) => /loading="lazy"/.test(img) && /decoding="async"/.test(img)), `${id} : photos chargées à la demande`);
  }
  ok("promotions : une fiche et une ancre par personne, recherche, liens vers le livre et l'accueil, photos chargées à la demande");
}

{
  for (const { id } of loaded) {
    const html = page("livre", id);
    const json = /<script id="livre-data" type="application\/json">(.*?)<\/script>/s.exec(html);
    assert.ok(json, `livre ${id} : données absentes`);
    assert.ok(!json[1].includes("<"));
    const period = JSON.parse(json[1]);
    assert.equal(period.id, id);
    assert.ok(period.sections.length > 0 && period.artworks.length > 0 && period.preface.fr.length === 3 && period.preface.en.length === 3);
    assert.ok(period.counts.students > 0);
    assert.ok(html.includes(`data-base="${BASE}"`) && html.includes('id="app"'));
    assert.ok(!html.includes('class="nav"'), "le livre est en plein écran, sans barre du site");
  }
  ok("livre : une page par promotion, données de la promotion seules, plein écran");
}

{
  const museum = page("museum");
  assert.ok(new RegExp(`href="${BASE}/accueil"[^>]*>← Quitter la visite`).test(museum), "bouton Quitter la visite");
  const heavy = scriptWeight(museum).total;
  assert.ok(heavy > 400_000, `le musée devrait embarquer la 3D (${heavy} octets)`);
  const museumFiles = scriptWeight(museum).files;
  const budget = { accueil: 25_000, promo: 25_000, livre: 120_000 };
  const pages = [["accueil", page("accueil"), budget.accueil], ...loaded.map(({ id }) => [`promo/${id}`, page("promo", id), budget.promo]), ...loaded.map(({ id }) => [`livre/${id}`, page("livre", id), budget.livre])];
  for (const [name, html, limit] of pages) {
    const { total, files } = scriptWeight(html);
    assert.ok(total <= limit, `${name} : ${total} octets de JavaScript (limite ${limit})`);
    const shared = [...files].filter((f) => museumFiles.has(f) && /three|Museum|RoomManager/i.test(fs.readFileSync(f, "utf8").slice(0, 4000)));
    assert.equal(shared.length, 0, `${name} embarque la 3D`);
    assert.ok(!/three\.module|WebGLRenderer/.test([...files].map((f) => fs.readFileSync(f, "utf8")).join("")), `${name} embarque Three.js`);
  }
  ok("poids : accueil et promotions sous 25 Ko de JavaScript, livre sous 120 Ko, aucune page hors musée n'embarque la 3D ; le musée a un bouton Quitter la visite");
}

{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "alhi-piege-"));
  const data = path.join(tmp, "data");
  fs.cpSync(path.join(PROJECT, "fixtures", periods[0]), path.join(data, periods[0]), { recursive: true });
  const sheet = path.join(data, periods[0], "sheet_etudiant.json");
  const students = JSON.parse(fs.readFileSync(sheet, "utf8"));
  students.push({ Nom: "<img src=x onerror=alert(1)>", Prenom: "Zoe", Filiere: "Ingenierie", Description: "</script><script>alert(2)</script>", ID: "Zoe_Piege" });
  fs.writeFileSync(sheet, JSON.stringify(students));
  const out = path.join(tmp, "dist");
  const run = spawnSync("npx", ["astro", "build", "--outDir", out], { cwd: PROJECT, env: { ...process.env, ARCHIVE_DATA_ROOT: data }, encoding: "utf8" });
  assert.equal(run.status, 0, `construction du jeu piégé : ${run.stderr.slice(-400)}`);
  const read = (...parts) => fs.readFileSync(path.join(out, ...parts, "index.html"), "utf8");
  const id = periods[0];
  for (const html of [read("accueil"), read("livre", id)]) {
    const block = /<script id="(?:people-index|livre-data)" type="application\/json">(.*?)<\/script>/s.exec(html);
    assert.ok(block && !block[1].includes("<"), "le JSON intégré ne doit contenir aucun < brut");
    assert.ok(block[1].includes("onerror=alert(1)"), "le nom piégé est bien présent, mais échappé");
    assert.equal((html.match(/<script/g) ?? []).length, (html.match(/<\/script>/g) ?? []).length, "balises script déséquilibrées");
  }
  const promo = read("promo", id);
  assert.ok(!promo.includes("<img src=x onerror") && promo.includes("&#60;img src=x onerror") || promo.includes("&lt;img src=x onerror"), "le nom doit être échappé dans la page de liste");
  fs.rmSync(tmp, { recursive: true, force: true });
  ok("échappement : un nom ou une description contenant du HTML ne casse ni l'accueil, ni la liste, ni le livre");
}

console.log(`\nTous les tests passent (${checks} groupes de vérifications).`);
