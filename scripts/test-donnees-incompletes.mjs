#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { syncDrive } from "./sync-drive.mjs";
import { cleanLabel, filiereLabel } from "../src/lib/labels.mjs";
import { buildShelfRows, rowWidth, SHELF_INNER, PROMOS_PER_ROW, MIN_ROWS } from "../src/lib/shelf.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(HERE, "..");
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), "donnees-incompletes-"));
let checks = 0;
const ok = (label) => { checks++; console.log(`  OK  ${label}`); };
const write = (file, content) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};

const cleanEnv = { ...process.env };
delete cleanEnv.ARCHIVE_DATA_ROOT;

console.log("Test des donnees incompletes\n");

{
  assert.equal(cleanLabel("Prepa_Business_1"), "Prepa Business 1");
  assert.equal(cleanLabel("Chapitre-6-Conclusion_du-client-1"), "Chapitre 6 Conclusion du client 1");
  assert.equal(cleanLabel("Initiation_à_l'algorithmique_et_à_la_programmation_en_C"), "Initiation à l'algorithmique et à la programmation en C");
  assert.equal(cleanLabel("Titre - sous-titre"), "Titre - sous titre");
  assert.equal(cleanLabel("  a__b  "), "a b");
  assert.equal(cleanLabel(undefined), "");
  ok("libelles : _ et - de nommage retires a l'affichage, tiret entoure d'espaces conserve");

  assert.equal(filiereLabel("Prepa_Business_1"), "Prepa Business · 1ère année");
  assert.equal(filiereLabel("Prepa_Ingenieur_2"), "Prepa Ingenieur · 2ème année");
  assert.equal(filiereLabel("Prepa_Business"), "Prepa Business");
  assert.equal(filiereLabel("Licence-2"), "Licence · 2ème année");
  assert.equal(filiereLabel("Prepa_Business_12"), "Prepa Business 12");
  assert.equal(filiereLabel(undefined), "");
  ok("filieres : le suffixe _1 / _2 devient 1ère / 2ème année a l'affichage, sans suffixe le nom est simplement nettoye");
}

{
  for (const n of [0, 1, 2, 6, 7, 13, 30]) {
    const periods = Array.from({ length: n }, (_, i) => `${2025 + i}-${2026 + i}`);
    const rows = buildShelfRows(periods);
    const shown = rows.flatMap((r) => r.items.filter((i) => i.type === "promo").map((i) => i.period));
    assert.deepEqual(shown, periods, `ordre ou presence des promotions (${n})`);
    assert.ok(rows.length >= MIN_ROWS, `au moins ${MIN_ROWS} rangees (${n})`);
    for (const row of rows) assert.ok(rowWidth(row) <= SHELF_INNER + 0.05, `rangee trop large (${n}) : ${rowWidth(row)}`);
    const promoRows = rows.filter((r) => r.promos > 0);
    assert.equal(PROMOS_PER_ROW, 6);
    assert.equal(promoRows.length, Math.ceil(n / 6), `rangees de promotions (${n})`);
    assert.equal(rows[0].promos, 0, "la 1re rangee est decorative");
    assert.equal(rows[rows.length - 1].promos, 0, "la derniere rangee est decorative");
    assert.deepEqual(buildShelfRows(periods), rows, "generation deterministe");
  }
  ok("etagere : promotions toutes presentes et dans l'ordre, aucune rangee ne depasse la largeur, une rangee de plus tous les 6 livres, rangees du haut et du bas decoratives");
}

{
  const FOLDER = "application/vnd.google-apps.folder";
  const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const xlsx = fs.readFileSync(path.join(HERE, "test-data", "classic-accents.xlsx"));
  const tree = {
    ROOT: [{ id: "P", name: "2025-2026", mimeType: FOLDER }],
    P: [
      { id: "E", name: "sheet_etudiant.xlsx", mimeType: XLSX },
      { id: "CO", name: "cours", mimeType: FOLDER },
    ],
    CO: [{ id: "F", name: "Commerce", mimeType: FOLDER }],
    F: [{ id: "C", name: "Droit", mimeType: FOLDER }],
    C: [{ id: "A", name: "1", mimeType: FOLDER }],
    A: [{ id: "PH", name: "placeholder.pdf", mimeType: "application/pdf" }],
  };
  const client = { list: async (id) => tree[id] ?? [], download: async () => xlsx };

  const out = tmpDir();
  const logs = [];
  const stats = await syncDrive({ client, rootId: "ROOT", outDir: out, log: (m) => logs.push(m) });
  assert.equal(stats.length, 1);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out, "2025-2026", "sheet_admin.json"), "utf8")), []);
  assert.ok(logs.some((l) => /sheet_admin/.test(l) && /introuvable/.test(l)), "feuille introuvable non signalee");
  ok("feuille sheet_admin introuvable : liste vide + avertissement, la synchro continue");

  const etu = JSON.parse(fs.readFileSync(path.join(out, "2025-2026", "sheet_etudiant.json"), "utf8"));
  assert.equal(etu.length, 2);
  assert.ok(logs.some((l) => /pas de dossier "photo"/.test(l)), "dossier photo absent non signale");
  ok("dossier photo absent : signale, la synchro continue");

  assert.ok(fs.existsSync(path.join(out, "2025-2026", "cours", "Commerce", "Droit", "1")));
  assert.ok(!fs.existsSync(path.join(out, "2025-2026", "cours", "Commerce", "Droit", "1", "placeholder.pdf")));
  assert.equal(stats[0].courses, 1);
  assert.equal(stats[0].files, 0);
  ok("cours dont le dossier ne contient que placeholder.pdf : cours conserve, sans PDF");
  fs.rmSync(out, { recursive: true, force: true });
}

{
  const FOLDER = "application/vnd.google-apps.folder";
  const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const xlsx = fs.readFileSync(path.join(HERE, "test-data", "classic-accents.xlsx"));
  const file = (id, name, mimeType = "application/octet-stream", webViewLink) => ({ id, name, mimeType, ...(webViewLink ? { webViewLink } : {}) });
  const tree = {
    ROOT: [{ id: "P", name: "2025-2026", mimeType: FOLDER }],
    P: [file("E", "sheet_etudiant.xlsx", XLSX), { id: "CO", name: "cours", mimeType: FOLDER }],
    CO: [{ id: "F", name: "Prepa_business", mimeType: FOLDER }, file("STRAY", "placeholder.pdf")],
    F: [
      { id: "C1", name: "Droit_civil", mimeType: FOLDER },
      { id: "C2", name: "Vide", mimeType: FOLDER },
      file("STRAY2", "placeholder.pdf"),
    ],
    C1: [
      file("a", "Chapitre 1.pdf"),
      file("b", "Chapitre 1.pdf"),
      file("c", "Cas pratique.docx"),
      file("d", "Attachments-Fwd_ cours.zip", undefined, "https://drive.google.com/file/d/d/view?usp=drivesdk"),
      file("g", "Document natif", "application/vnd.google-apps.document", "https://docs.google.com/document/d/g/edit"),
      file("s", "Raccourci", "application/vnd.google-apps.shortcut"),
      file("p", "placeholder.pdf"),
      file("m", "metadata.json"),
      file("h", ".DS_Store"),
    ],
    C2: [file("q", "placeholder.pdf")],
  };
  const content = (f) =>
    f.name === "metadata.json" ? Buffer.from('{"intitule":"Droit civil","volumeHoraire":30}') : f.id === "E" ? xlsx : Buffer.from(f.name);
  const downloaded = [];
  const client = { list: async (id) => tree[id] ?? [], download: async (f) => { downloaded.push(f.id); return content(f); } };
  const out = tmpDir();
  const logs = [];
  const stats = await syncDrive({ client, rootId: "ROOT", outDir: out, log: (m) => logs.push(m) });
  const droit = path.join(out, "2025-2026", "cours", "Prepa_business", "Droit_civil");
  assert.deepEqual(fs.readdirSync(droit).sort(), ["liens.json", "metadata.json"]);
  const liens = JSON.parse(fs.readFileSync(path.join(droit, "liens.json"), "utf8"));
  assert.deepEqual(liens.map((l) => l.name).sort(), ["Attachments-Fwd_ cours.zip", "Cas pratique.docx", "Chapitre 1.pdf", "Chapitre 1.pdf", "Document natif"]);
  assert.equal(liens.find((l) => l.name === "Attachments-Fwd_ cours.zip").url, "https://drive.google.com/file/d/d/view?usp=drivesdk");
  assert.equal(liens.find((l) => l.name === "Cas pratique.docx").url, "https://drive.google.com/file/d/c/view");
  assert.equal(liens.find((l) => l.name === "Document natif").url, "https://docs.google.com/document/d/g/edit");
  assert.deepEqual(downloaded.sort(), ["E", "m"]);
  assert.equal(stats[0].files, 5);
  assert.equal(stats[0].courses, 2);
  assert.ok(logs.some((l) => /Raccourci/.test(l) && /raccourci Drive/.test(l)), "raccourci non signale");
  ok("cours en fichiers directs : seuls metadata.json et les feuilles sont telecharges ; un lien Drive par fichier (pdf, docx, zip, document Google, doublon de nom) ; placeholder, fichier cache et raccourci ecartes");

  const r = spawnSync(process.execPath, ["--input-type=module", "-e", `
    import { loadPeriodData } from ${JSON.stringify(path.join(PROJECT, "src/lib/data.mjs"))};
    console.log(JSON.stringify(loadPeriodData("2025-2026").courses));
  `], { env: { ...cleanEnv, ARCHIVE_DATA_ROOT: out }, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const courses = JSON.parse(r.stdout);
  const dc = courses.find((c) => c.nomCours === "Droit_civil");
  const vide = courses.find((c) => c.nomCours === "Vide");
  assert.equal(dc.annee, "");
  assert.equal(dc.intitule, "Droit civil");
  assert.equal(dc.volumeHoraire, 30);
  assert.deepEqual(dc.supports.map((x) => x.ext).sort(), ["", "docx", "pdf", "pdf", "zip"]);
  assert.ok(dc.supports.every((x) => /^https:\/\/(drive|docs)\.google\.com\//.test(x.url) && x.relPath === undefined));
  assert.equal(vide.supports.length, 0);
  assert.equal(vide.intitule, "Vide");
  ok("data.mjs sur ce rangement : titre et volume horaire depuis metadata.json, un support avec lien Drive par fichier, cours vide present sans lien");
  fs.rmSync(out, { recursive: true, force: true });
}

const root = tmpDir();
const P = path.join(root, "2025-2026");
write(
  path.join(P, "sheet_etudiant.json"),
  JSON.stringify([
    { Nom: "Ba", Prenom: "Aminata", Filiere: "Commerce", Description: "ok", ID: "Ba_Aminata" },
    { Nom: "Sy", Prenom: "Mariam", Filiere: "Commerce", Description: "", ID: "Sy_Mariam" },
    { Nom: "Diop", Prenom: "", Filiere: "", Description: "", ID: "" },
  ])
);
write(path.join(P, "sheet_admin.json"), JSON.stringify([{ Nom: "Fall", Prenom: "", Poste: "", Description: "" }]));
write(path.join(P, "photo", "Commerce", "Ba_Aminata.jpg"), "jpg");
write(path.join(P, "cours", "Commerce", "Droit", "1", "support.pdf"), "%PDF-1.4");
write(path.join(P, "cours", "Commerce", "Droit", "1", "metadata.json"), JSON.stringify({ intitule: "Droit", volumeHoraire: 20 }));
write(path.join(P, "cours", "Commerce", "Maths", "1", "placeholder.pdf"), "%PDF-1.4");
write(path.join(P, "cours", "Commerce", "Compta_generale", "Chapitre_1.pdf"), "%PDF-1.4");
write(path.join(P, "cours", "Commerce", "Compta_generale", "Cas_pratique.docx"), "docx");
write(path.join(P, "cours", "Commerce", "Compta_generale", "Chapitre-6-Conclusion_du-client-1.pdf"), "%PDF-1.4");
write(path.join(P, "cours", "Commerce", "Compta_generale", "2", "support.pdf"), "%PDF-1.4");

{
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", `
    import { loadPeriodData, PLACEHOLDER_PHOTO } from ${JSON.stringify(path.join(PROJECT, "src/lib/data.mjs"))};
    const d = loadPeriodData("2025-2026");
    console.log(JSON.stringify({ d, PLACEHOLDER_PHOTO }));
  `], { env: { ...cleanEnv, ARCHIVE_DATA_ROOT: root }, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const { d, PLACEHOLDER_PHOTO } = JSON.parse(r.stdout);

  const byId = Object.fromEntries(d.students.map((s) => [s.Nom, s]));
  assert.equal(byId.Ba.photoPath, "2025-2026/photo/Commerce/Ba_Aminata.jpg");
  assert.equal(byId.Sy.photoPath, PLACEHOLDER_PHOTO);
  assert.equal(byId.Diop.photoPath, PLACEHOLDER_PHOTO);
  ok("photo absente, ID vide ou filiere vide : placeholder (la vraie photo reste utilisee)");

  const commerce = d.filiereGroups.find((g) => g.filiere === "Commerce");
  assert.equal(commerce.students.length, 2);
  assert.equal(commerce.groupPhotoPath, PLACEHOLDER_PHOTO);
  const sans = d.filiereGroups.find((g) => g.filiere === "Filiere non renseignee");
  assert.ok(sans && sans.students.length === 1, "l'etudiant sans filiere a disparu");
  ok("photo de groupe absente : placeholder ; etudiant sans filiere : present, groupe a part");

  assert.equal(d.admins.length, 1);
  assert.equal(d.admins[0].Poste, "");
  const droit = d.courses.find((c) => c.nomCours === "Droit");
  const maths = d.courses.find((c) => c.nomCours === "Maths");
  const comptas = d.courses.filter((c) => c.nomCours === "Compta_generale");
  assert.equal(comptas.length, 2);
  assert.deepEqual(comptas.map((c) => c.annee).sort(), ["", "2"]);
  assert.equal(comptas.find((c) => c.annee === "2").supports.length, 1);
  const compta = comptas.find((c) => c.annee === "");
  assert.equal(droit.annee, "1");
  assert.equal(droit.supports.length, 1);
  assert.equal(maths.supports.length, 0);
  assert.equal(compta.annee, "");
  assert.equal(compta.intitule, "Compta generale");
  assert.deepEqual(compta.supports.map((x) => x.nom).sort(), ["Cas pratique", "Chapitre 1", "Chapitre 6 Conclusion du client 1"]);
  ok("cellules vides conservees telles quelles ; cours sans fichier : present, sans lien ; fichiers directs et dossier annee acceptes, y compris ensemble dans un meme cours");
}

{
  const r = spawnSync(process.execPath, [path.join(HERE, "dry-build.mjs")], { env: { ...cleanEnv, ARCHIVE_DATA_ROOT: root }, encoding: "utf8" });
  assert.equal(r.status, 0, `dry-build ne doit pas bloquer :\n${r.stdout}\n${r.stderr}`);
  assert.match(r.stdout, /AVERTISSEMENT/);
  assert.match(r.stdout, /Photo manquante pour "Sy_Mariam"/);
  assert.match(r.stdout, /Photo de groupe manquante pour la filiere "Commerce"/);
  assert.match(r.stdout, /Aucun support pour le cours "Commerce\/Maths\/1"/);
  assert.doesNotMatch(r.stdout, /Aucun support pour le cours "Commerce\/Compta_generale"/);
  assert.match(r.stdout, /sans ID/);
  ok("dry-build : photos, photo de groupe, cours sans fichier, ID vide -> avertissements, code de sortie 0");
}

{
  const dup = tmpDir();
  write(
    path.join(dup, "2025-2026", "sheet_etudiant.json"),
    JSON.stringify([
      { Nom: "Ba", Prenom: "Aminata", Filiere: "Commerce", Description: "", ID: "Ba_Aminata" },
      { Nom: "Ba", Prenom: "Aminata", Filiere: "Commerce", Description: "", ID: "Ba_Aminata" },
    ])
  );
  const r = spawnSync(process.execPath, [path.join(HERE, "dry-build.mjs")], { env: { ...cleanEnv, ARCHIVE_DATA_ROOT: dup }, encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Doublon d'ID/);
  ok("dry-build : un doublon d'ID bloque toujours (code de sortie 1, message explicite)");

  const vides = tmpDir();
  write(
    path.join(vides, "2025-2026", "sheet_etudiant.json"),
    JSON.stringify([
      { Nom: "A", Prenom: "", Filiere: "", Description: "", ID: "" },
      { Nom: "B", Prenom: "", Filiere: "", Description: "", ID: "" },
    ])
  );
  const r2 = spawnSync(process.execPath, [path.join(HERE, "dry-build.mjs")], { env: { ...cleanEnv, ARCHIVE_DATA_ROOT: vides }, encoding: "utf8" });
  assert.equal(r2.status, 0, r2.stdout + r2.stderr);
  ok("dry-build : plusieurs ID vides ne sont pas pris pour un doublon");
  fs.rmSync(dup, { recursive: true, force: true });
  fs.rmSync(vides, { recursive: true, force: true });
}

fs.rmSync(root, { recursive: true, force: true });
console.log(`\nTous les tests passent (${checks} verifications).`);
