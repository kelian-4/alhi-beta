#!/usr/bin/env node
// =============================================================================
// Test du comportement face a des donnees INCOMPLETES, sans reseau :
//   - synchro Drive : colonne absente, feuille introuvable, cours sans PDF
//     (placeholder.pdf) -> avertissements, jamais d'arret ;
//   - data.mjs      : photo manquante -> placeholder, etudiants sans filiere ou
//     sans photos toujours presents, cours sans PDF sans lien ;
//   - dry-build     : photos / PDF / cellules vides -> avertissements (exit 0),
//     doublon d'ID -> blocage (exit 1).
//
//   npm run test:donnees
// =============================================================================

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { syncDrive } from "./sync-drive.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(HERE, "..");
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), "donnees-incompletes-"));
let checks = 0;
const ok = (label) => { checks++; console.log(`  OK  ${label}`); };
const write = (file, content) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};

// Variables heritees de l'environnement qui fausseraient les tests.
const cleanEnv = { ...process.env };
delete cleanEnv.ARCHIVE_DATA_ROOT;

console.log("Test des donnees incompletes\n");

// ---------------------------------------------------------------------------
// 1) Synchro Drive avec un faux client (aucun reseau)
// ---------------------------------------------------------------------------
{
  const FOLDER = "application/vnd.google-apps.folder";
  const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  // Feuille servie : Nom, Prenom, Filiere, Description, ID (pas de colonne Poste).
  const xlsx = fs.readFileSync(path.join(HERE, "test-data", "classic-accents.xlsx"));
  const tree = {
    ROOT: [{ id: "P", name: "2025-2026", mimeType: FOLDER }],
    P: [
      { id: "E", name: "sheet_etudiant.xlsx", mimeType: XLSX },
      // pas de sheet_admin du tout
      { id: "CO", name: "cours", mimeType: FOLDER },
    ],
    CO: [{ id: "F", name: "Commerce", mimeType: FOLDER }],
    F: [{ id: "C", name: "Droit", mimeType: FOLDER }],
    C: [{ id: "A", name: "1", mimeType: FOLDER }],
    // dossier de cours qui ne contient que le placeholder.pdf du Drive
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
  assert.equal(stats[0].pdfs, 0);
  ok("cours dont le dossier ne contient que placeholder.pdf : cours conserve, sans PDF");
  fs.rmSync(out, { recursive: true, force: true });
}

// ---------------------------------------------------------------------------
// 2) data.mjs + dry-build sur une racine de donnees volontairement incomplete
// ---------------------------------------------------------------------------
const root = tmpDir();
const P = path.join(root, "2025-2026");
write(
  path.join(P, "sheet_etudiant.json"),
  JSON.stringify([
    { Nom: "Ba", Prenom: "Aminata", Filiere: "Commerce", Description: "ok", ID: "Ba_Aminata" },
    { Nom: "Sy", Prenom: "Mariam", Filiere: "Commerce", Description: "", ID: "Sy_Mariam" }, // photo manquante
    { Nom: "Diop", Prenom: "", Filiere: "", Description: "", ID: "" }, // presque tout vide
  ])
);
write(path.join(P, "sheet_admin.json"), JSON.stringify([{ Nom: "Fall", Prenom: "", Poste: "", Description: "" }]));
write(path.join(P, "photo", "Commerce", "Ba_Aminata.jpg"), "jpg"); // seule photo presente, pas de photo_group.png
write(path.join(P, "cours", "Commerce", "Droit", "1", "support.pdf"), "%PDF-1.4");
write(path.join(P, "cours", "Commerce", "Droit", "1", "metadata.json"), JSON.stringify({ intitule: "Droit", volumeHoraire: 20 }));
write(path.join(P, "cours", "Commerce", "Maths", "1", "placeholder.pdf"), "%PDF-1.4"); // cours sans support.pdf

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
  assert.equal(droit.hasPdf, true);
  assert.equal(maths.hasPdf, false);
  assert.equal(maths.pdfRelPath, null);
  ok("cellules vides conservees telles quelles ; cours sans support.pdf : present, sans PDF");
}

{
  const r = spawnSync(process.execPath, [path.join(HERE, "dry-build.mjs")], { env: { ...cleanEnv, ARCHIVE_DATA_ROOT: root }, encoding: "utf8" });
  assert.equal(r.status, 0, `dry-build ne doit pas bloquer :\n${r.stdout}\n${r.stderr}`);
  assert.match(r.stdout, /AVERTISSEMENT/);
  assert.match(r.stdout, /Photo manquante pour "Sy_Mariam"/);
  assert.match(r.stdout, /Photo de groupe manquante pour la filiere "Commerce"/);
  assert.match(r.stdout, /PDF manquant pour le cours "Commerce\/Maths\/1"/);
  assert.match(r.stdout, /sans ID/);
  ok("dry-build : photos, photo de groupe, PDF, ID vide -> avertissements, code de sortie 0");
}

{
  // Doublon d'ID : le seul cas qui bloque toujours.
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

  // Plusieurs IDs vides ne sont pas des doublons.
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
