#!/usr/bin/env node
// =============================================================================
// Test du connecteur Google Drive (scripts/sync-drive.mjs), SANS reseau et sans
// compte Google : un faux serveur local imite le point d'authentification et
// l'API Drive (listage pagine, telechargement, export de Google Sheet, erreurs).
// Les donnees servies sont dans scripts/test-data/mock-drive/ : c'est
// l'arborescence reelle envoyee sur le Drive de test.
//
//   npm run test:drive
//
// Ce test valide la LOGIQUE du connecteur. Il ne remplace pas un essai avec une
// vraie cle de compte de service (`npm run check-drive`).
// =============================================================================

import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  createClient,
  getAccessToken,
  loadCredentials,
  parseFolderId,
  sheetToRecords,
  syncDrive,
  SyncError,
} from "./sync-drive.mjs";
import { MOCK_ROOT, privatePem, startMock } from "./mock-drive-server.mjs";
import { loadEnv, parseEnv } from "./load-env.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(HERE, "..");

// ------------------------------- utilitaires ----------------------------------

const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), "sync-drive-test-"));
const quiet = () => {};
let checks = 0;
const ok = (label) => { checks++; console.log(`  OK  ${label}`); };

function listFiles(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? listFiles(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name))]
  );
}

async function clientFor(mock) {
  const creds = { email: "test@projet.iam.gserviceaccount.com", key: privatePem, tokenUri: mock.tokenUri };
  return createClient({ token: await getAccessToken(creds), apiBase: mock.apiBase, retryDelayMs: 5 });
}

// ---------------------------------- tests -------------------------------------

console.log("Test du connecteur Google Drive (faux serveur local)\n");

// 1) Synchronisation complete : pagination forcee (2 par page) + une erreur 503 passagere
{
  const mock = await startMock({ pageSize: 2, failFirstList: true });
  const out = tmpDir();
  const stats = await syncDrive({ client: await clientFor(mock), rootId: "ROOT", outDir: out, log: quiet });

  assert.equal(stats.length, 1);
  assert.deepEqual(
    { s: stats[0].students, a: stats[0].admins, p: stats[0].photos, c: stats[0].courses, f: stats[0].pdfs },
    { s: 4, a: 2, p: 6, c: 2, f: 2 }
  );
  ok("authentification (JWT RS256 verifie par le serveur) + synchro de la promotion 2025-2026");
  assert.equal(mock.calls.fail, 1); assert.ok(mock.calls.list > 8);
  ok("l'erreur serveur 503 passagere est reessayee, et le listage pagine (2 par page) est complet");

  const students = JSON.parse(fs.readFileSync(path.join(out, "2025-2026", "sheet_etudiant.json"), "utf8"));
  assert.deepEqual(students.map((s) => s.ID), ["Ba_Aminata", "Okafor_Chinedu", "Mensah_Kofi", "Sy_Mariam"]);
  assert.deepEqual(Object.keys(students[0]), ["Nom", "Prenom", "Filiere", "Description", "ID"]);
  const admins = JSON.parse(fs.readFileSync(path.join(out, "2025-2026", "sheet_admin.json"), "utf8"));
  assert.deepEqual(admins.map((a) => a.Poste), ["Directrice academique", "Responsable administratif"]);
  ok("les feuilles Excel deviennent des JSON au format des fixtures (colonnes et valeurs)");

  const src = path.join(MOCK_ROOT, "2025-2026");
  const expected = ["photo", "cours"].flatMap((d) => listFiles(path.join(src, d), src));
  for (const rel of expected) assert.equal(sha(path.join(out, "2025-2026", rel)), sha(path.join(src, rel)), `contenu different : ${rel}`);
  assert.equal(expected.length, 10);
  ok("photos, PDF et metadata.json sont identiques a la source, octet pour octet (10 fichiers)");

  assert.ok(!fs.existsSync(path.join(out, "brouillon")));
  assert.ok(!fs.existsSync(`${out}.tmp`));
  ok("le dossier qui n'est pas une promotion est ignore, et aucun dossier temporaire ne reste");

  const dry = spawnSync(process.execPath, ["scripts/dry-build.mjs", "--root", out], { cwd: PROJECT, encoding: "utf8" });
  assert.equal(dry.status, 0, dry.stdout + dry.stderr);
  ok("le vrai dry-build valide les donnees synchronisees");

  mock.close(); fs.rmSync(out, { recursive: true, force: true });
}

// 2) Google Sheets natifs : exportes en .xlsx, meme resultat
{
  const mock = await startMock({ gsheets: new Set(["sheet_etudiant", "sheet_admin"]) });
  const out = tmpDir();
  const stats = await syncDrive({ client: await clientFor(mock), rootId: "ROOT", outDir: out, log: quiet });
  assert.equal(mock.calls.export, 2);
  assert.equal(stats[0].students, 4); assert.equal(stats[0].admins, 2);
  ok("les Google Sheets natifs (nom sans extension) sont exportes puis lus comme des Excel");
  mock.close(); fs.rmSync(out, { recursive: true, force: true });
}

// 3) Un echec ne detruit pas la derniere synchro valide
{
  const mock = await startMock();
  const out = tmpDir();
  fs.writeFileSync(path.join(out, "ancienne-donnee.txt"), "a conserver");
  const bad = createClient({ token: "mauvais-jeton", apiBase: mock.apiBase, retryDelayMs: 5 });
  await assert.rejects(syncDrive({ client: bad, rootId: "ROOT", outDir: out, log: quiet }), (e) => e instanceof SyncError && /401/.test(e.message));
  assert.equal(fs.readFileSync(path.join(out, "ancienne-donnee.txt"), "utf8"), "a conserver");
  assert.ok(!fs.existsSync(`${out}.tmp`));
  ok("jeton refuse (401) : erreur claire, et l'ancien dossier synchronise est intact");

  await assert.rejects(
    syncDrive({ client: await clientFor(mock), rootId: "ID_QUI_NEXISTE_PAS", outDir: out, log: quiet }),
    (e) => e instanceof SyncError && /404/.test(e.message) && /partage/.test(e.message)
  );
  ok("dossier racine introuvable (404) : le message explique de partager le dossier avec le compte de service");
  mock.close(); fs.rmSync(out, { recursive: true, force: true });
}

// 4) Authentification : un JWT signe avec une autre cle est refuse
{
  const mock = await startMock();
  const other = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" });
  await assert.rejects(
    getAccessToken({ email: "test@projet.iam.gserviceaccount.com", key: other, tokenUri: mock.tokenUri }),
    (e) => e instanceof SyncError && /400/.test(e.message)
  );
  await assert.rejects(getAccessToken({ email: "x", key: "pas une cle", tokenUri: mock.tokenUri }), (e) => e instanceof SyncError && /illisible/.test(e.message));
  ok("signature invalide refusee par Google, et cle privee illisible signalee clairement");
  mock.close();
}

// 5) Lecture des feuilles : accents, nombres, lignes vides, colonnes manquantes
{
  const classic = fs.readFileSync(path.join(HERE, "test-data", "classic-accents.xlsx"));
  const cols = ["Nom", "Prenom", "Filiere", "Description", "ID"];
  const rec = await sheetToRecords(classic, "classique", cols);
  assert.deepEqual(rec, [
    { Nom: "Diop", Prenom: "Awa", Filiere: "Commerce", Description: "Test", ID: "12345" },
    { Nom: "Ndiaye", Prenom: "Fatou", Filiere: "Commerce", Description: "", ID: "Ndiaye_Fatou" },
  ]);
  ok('en-tete "Prénom" accepte, nombre converti en texte, ligne vide ignoree');
  // Colonne absente : pas d'erreur, cellules vides, et un avertissement precis.
  const warnings = [];
  const withMissing = await sheetToRecords(classic, "[2025-2026] sheet_etudiant.xlsx", [...cols, "Telephone"], (m) => warnings.push(m));
  assert.equal(withMissing.length, 2);
  assert.ok(withMissing.every((r) => r.Telephone === ""));
  assert.equal(withMissing[0].Nom, "Diop");
  assert.equal(warnings.length, 1);
  assert.ok(/Telephone/.test(warnings[0]) && /Colonnes trouvees/.test(warnings[0]));
  // Un fichier qui n'est pas un Excel reste une vraie erreur.
  await assert.rejects(sheetToRecords(Buffer.from("pas un excel"), "x", cols), (e) => e instanceof SyncError && /illisible/.test(e.message));
  ok("colonne absente : cellules vides + avertissement ; fichier non Excel : erreur precise");
}

// 6) Configuration
{
  assert.throws(() => loadCredentials({}), (e) => e instanceof SyncError && /GOOGLE_SERVICE_ACCOUNT_JSON/.test(e.message));
  assert.throws(() => loadCredentials({ GOOGLE_SERVICE_ACCOUNT_JSON: "{pas du json" }), (e) => /JSON valide/.test(e.message));
  assert.throws(() => loadCredentials({ GOOGLE_SERVICE_ACCOUNT_JSON: "{}" }), (e) => /client_email/.test(e.message));
  const parsed = parseEnv('\uFEFF# commentaire\nexport A=1\nB="deux mots" # fin\nC=\'simple\'\r\nD=trois # note\n\nE=\n  F = 6 \nligne invalide\n');
  assert.deepEqual(parsed, { A: "1", B: "deux mots", C: "simple", D: "trois", E: "", F: "6" });
  const envFile = path.join(tmpDir(), ".env");
  fs.writeFileSync(envFile, "DRIVE_ROOT_FOLDER_ID=depuis-le-env\nDRIVE_DATA_DIR=depuis-le-env\n");
  const target = { DRIVE_DATA_DIR: "deja-defini" };
  assert.deepEqual(loadEnv(envFile, target), ["DRIVE_ROOT_FOLDER_ID"]);
  assert.deepEqual(target, { DRIVE_DATA_DIR: "deja-defini", DRIVE_ROOT_FOLDER_ID: "depuis-le-env" });
  assert.deepEqual(loadEnv(path.join(path.dirname(envFile), "absent.env"), {}), []);
  const home = fs.mkdtempSync(path.join(PROJECT, ".tmp-home-"));
  const keyJson = JSON.stringify({ client_email: "a@b", private_key: "k" });
  fs.writeFileSync(path.join(home, "cle.json"), keyJson);
  const viaFile = loadCredentials({ GOOGLE_SERVICE_ACCOUNT_FILE: path.join(home, "cle.json") });
  assert.equal(viaFile.email, "a@b");
  const savedHome = process.env.HOME; process.env.HOME = home;
  const viaTilde = loadCredentials({ GOOGLE_SERVICE_ACCOUNT_FILE: "~/cle.json" });
  process.env.HOME = savedHome; fs.rmSync(home, { recursive: true, force: true });
  assert.equal(viaTilde.email, "a@b");
  ok("fichier .env : lu sans ecraser l'environnement ; chemin de la cle avec ~/ accepte");
  const c = loadCredentials({ GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: "a@b", private_key: "k" }) });
  assert.equal(c.tokenUri, "https://oauth2.googleapis.com/token");
  assert.equal(parseFolderId("https://drive.google.com/drive/folders/1DDs-ewn2x4GQlJVa5suBUo1Gp3mHjD9h?usp=sharing"), "1DDs-ewn2x4GQlJVa5suBUo1Gp3mHjD9h");
  assert.equal(parseFolderId("  1DDs-ewn2x4GQlJVa5suBUo1Gp3mHjD9h "), "1DDs-ewn2x4GQlJVa5suBUo1Gp3mHjD9h");
  ok("cle absente / invalide / incomplete : erreurs claires ; l'URL du dossier est acceptee a la place de l'id");
}

console.log(`\nTous les tests passent (${checks} verifications).`);
