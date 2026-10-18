#!/usr/bin/env node
// =============================================================================
// Synchronise l'archive depuis Google Drive vers un dossier LOCAL qui a
// exactement la meme structure que fixtures/ :
//
//   .drive-data/<periode>/sheet_etudiant.json
//                        /sheet_admin.json
//                        /photo/<Filiere>/<ID>.jpg  et  photo_group.png
//                        /cours/<Filiere>/<Cours>/<annee>/support.pdf + metadata.json
//
// Le reste du projet (data.mjs, dry-build, copy-assets, pages Astro) n'a donc
// pas a savoir que les donnees viennent de Drive : on lui indique simplement ce
// dossier avec ARCHIVE_DATA_ROOT=.drive-data (fait par `npm run build:drive`
// et par la CI). Le dry-build valide ces donnees exactement comme les fixtures.
//
// Structure attendue sur Drive (dossier racine partage avec le compte de service) :
//
//   <racine>/2024-2025/sheet_etudiant   (Excel .xlsx OU Google Sheet)
//                      sheet_admin      (Excel .xlsx OU Google Sheet)
//                      photo/<Filiere>/...
//                      cours/<Filiere>/<Cours>/<annee>/...
//
// Usage :
//   npm run check-drive    -> liste ce que le script voit sur Drive (rien n'est telecharge)
//   npm run sync-drive     -> telecharge dans .drive-data/
//   npm run build:drive    -> synchronise puis construit le site
//
// Configuration (variables d'environnement) :
//   GOOGLE_SERVICE_ACCOUNT_JSON  contenu complet du fichier JSON de la cle
//   GOOGLE_SERVICE_ACCOUNT_FILE  ... ou chemin vers ce fichier (usage local)
//   DRIVE_ROOT_FOLDER_ID         id (ou URL) du dossier racine de l'archive
//   DRIVE_DATA_DIR               dossier de sortie (defaut : .drive-data)
//   DRIVE_API_BASE               URL de l'API Drive (defaut : API officielle ;
//                                change uniquement par les tests)
//
// Aucune dependance Google : l'authentification (JWT RS256) utilise node:crypto.
// =============================================================================

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import readXlsxFile from "read-excel-file/node";
import { loadEnv } from "./load-env.mjs";

const FOLDER = "application/vnd.google-apps.folder";
const GSHEET = "application/vnd.google-apps.spreadsheet";
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const SCOPE = "https://www.googleapis.com/auth/drive.readonly";
const DEFAULT_API = "https://www.googleapis.com/drive/v3";
const DEFAULT_TOKEN_URI = "https://oauth2.googleapis.com/token";
const PERIOD_RE = /^\d{4}-\d{4}$/;

// Colonnes attendues dans chaque feuille (voir README). Les en-tetes sont
// compares sans accents ni casse : "Prénom" et "prenom" sont acceptes.
const SHEET_COLUMNS = {
  sheet_etudiant: ["Nom", "Prenom", "Filiere", "Description", "ID"],
  sheet_admin: ["Nom", "Prenom", "Poste", "Description"],
};

export class SyncError extends Error {}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) =>
  String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
const stripExt = (name) => name.replace(/\.(xlsx|xls)$/i, "");

// Un nom venant de Drive ne doit jamais pouvoir sortir du dossier de sortie.
function safeName(name) {
  if (!name || name === "." || name === ".." || /[\\/\0]/.test(name)) {
    throw new SyncError(`Nom de fichier ou de dossier non supporte sur Drive : "${name}"`);
  }
  return name;
}

// ---------------------------------------------------------------------------
// Authentification : compte de service -> jeton d'acces (JWT RS256, sans lib)
// ---------------------------------------------------------------------------

export function loadCredentials(env = process.env) {
  let raw = env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw && env.GOOGLE_SERVICE_ACCOUNT_FILE) {
    try {
      const file = env.GOOGLE_SERVICE_ACCOUNT_FILE.replace(/^~(?=[\\/]|$)/, os.homedir());
      raw = fs.readFileSync(path.resolve(file), "utf8");
    } catch {
      throw new SyncError(`Impossible de lire GOOGLE_SERVICE_ACCOUNT_FILE (${env.GOOGLE_SERVICE_ACCOUNT_FILE}).`);
    }
  }
  if (!raw) {
    throw new SyncError(
      "Aucune cle Google fournie. Definis GOOGLE_SERVICE_ACCOUNT_JSON (contenu du fichier JSON)\n" +
        "ou GOOGLE_SERVICE_ACCOUNT_FILE (chemin du fichier). Voir README, section Google Drive."
    );
  }
  let creds;
  try {
    creds = JSON.parse(raw);
  } catch {
    throw new SyncError("La cle Google n'est pas un JSON valide (colle le fichier ENTIER, accolades comprises).");
  }
  for (const k of ["client_email", "private_key"]) {
    if (!creds[k]) throw new SyncError(`La cle Google ne contient pas "${k}" : ce n'est pas une cle de compte de service.`);
  }
  return { email: creds.client_email, key: creds.private_key, tokenUri: creds.token_uri || DEFAULT_TOKEN_URI };
}

export async function getAccessToken(creds) {
  const now = Math.floor(Date.now() / 1000);
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned =
    enc({ alg: "RS256", typ: "JWT" }) +
    "." +
    enc({ iss: creds.email, scope: SCOPE, aud: creds.tokenUri, iat: now, exp: now + 3600 });
  let signature;
  try {
    signature = crypto.createSign("RSA-SHA256").update(unsigned).sign(creds.key).toString("base64url");
  } catch {
    throw new SyncError("La cle privee du compte de service est illisible (fichier JSON incomplet ou modifie ?).");
  }
  const res = await fetch(creds.tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
  });
  if (!res.ok) {
    throw new SyncError(`Google refuse l'authentification (HTTP ${res.status}). Reponse : ${(await res.text()).slice(0, 300)}`);
  }
  const body = await res.json();
  if (!body.access_token) throw new SyncError("Google n'a pas renvoye de jeton d'acces.");
  return body.access_token;
}

// ---------------------------------------------------------------------------
// Client Drive minimal (lecture seule) : lister un dossier, telecharger un fichier
// ---------------------------------------------------------------------------

export function createClient({ token, apiBase = DEFAULT_API, retryDelayMs = 400 }) {
  async function request(url, { binary = false, what = "" } = {}) {
    for (let attempt = 1; ; attempt++) {
      let res;
      try {
        res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      } catch (e) {
        if (attempt >= 4) throw new SyncError(`Reseau indisponible (${e.message}).`);
        await sleep(retryDelayMs * attempt);
        continue;
      }
      if (res.ok) return binary ? Buffer.from(await res.arrayBuffer()) : res.json();
      if ((res.status === 429 || res.status >= 500) && attempt < 4) {
        await sleep(retryDelayMs * attempt);
        continue;
      }
      const detail = (await res.text()).slice(0, 200).replace(/\s+/g, " ");
      if (res.status === 401) throw new SyncError("Jeton refuse par Drive (401). La cle du compte de service est-elle valide ?");
      if (res.status === 403) throw new SyncError(`Acces refuse par Drive (403)${what}. L'API Google Drive est-elle activee, et le dossier partage avec le compte de service ? ${detail}`);
      if (res.status === 404) throw new SyncError(`Introuvable sur Drive (404)${what}. Le dossier est-il bien partage avec l'adresse e-mail du compte de service (en lecteur) ?`);
      throw new SyncError(`Erreur Drive HTTP ${res.status}${what} : ${detail}`);
    }
  }

  return {
    async list(folderId, what = "") {
      const files = [];
      let pageToken;
      do {
        const params = new URLSearchParams({
          q: `'${folderId}' in parents and trashed=false`,
          fields: "nextPageToken,files(id,name,mimeType,size)",
          pageSize: "1000",
          orderBy: "name",
          supportsAllDrives: "true",
          includeItemsFromAllDrives: "true",
        });
        if (pageToken) params.set("pageToken", pageToken);
        const page = await request(`${apiBase}/files?${params}`, { what: what || ` (dossier ${folderId})` });
        files.push(...(page.files || []));
        pageToken = page.nextPageToken;
      } while (pageToken);
      return files;
    },

    // Les Google Sheets natifs n'ont pas de contenu binaire : on les exporte en .xlsx.
    async download(file) {
      const url =
        file.mimeType === GSHEET
          ? `${apiBase}/files/${file.id}/export?${new URLSearchParams({ mimeType: XLSX })}`
          : `${apiBase}/files/${file.id}?alt=media&supportsAllDrives=true`;
      return request(url, { binary: true, what: ` (fichier ${file.name})` });
    },
  };
}

// Petit pool de telechargements en parallele (4 a la fois).
async function mapLimit(items, limit, fn) {
  const queue = [...items];
  const workers = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    while (queue.length) await fn(queue.shift());
  });
  await Promise.all(workers);
}

// ---------------------------------------------------------------------------
// Feuilles Excel / Google Sheets -> JSON (meme format que fixtures/*/sheet_*.json)
// ---------------------------------------------------------------------------

export async function sheetToRecords(buffer, label, columns, warn = () => {}) {
  let sheets;
  try {
    sheets = await readXlsxFile(buffer);
  } catch (e) {
    throw new SyncError(`${label} : fichier Excel illisible (${e.message}).`);
  }
  const rows = sheets[0]?.data ?? [];
  if (rows.length === 0) {
    warn(`${label} : la feuille est vide, aucune ligne importee.`);
    return [];
  }

  // Donnees incompletes : une colonne absente n'arrete pas la synchro, ses
  // cellules sont simplement vides (le site n'affiche rien a cet endroit).
  const header = rows[0].map(norm);
  const index = columns.map((c) => header.indexOf(norm(c)));
  const missing = columns.filter((_, i) => index[i] === -1);
  if (missing.length) {
    warn(
      `${label} : colonne(s) absente(s) : ${missing.join(", ")} (cellules considerees vides). ` +
        `Colonnes trouvees : ${rows[0].filter(Boolean).join(", ") || "(aucune)"}`
    );
  }
  const cell = (v) => (v == null ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim());
  return rows
    .slice(1)
    .map((r) => Object.fromEntries(columns.map((c, i) => [c, cell(r[index[i]])])))
    .filter((rec) => Object.values(rec).some((v) => v !== "")); // ignore les lignes vides
}

// ---------------------------------------------------------------------------
// Parcours d'une promotion
// ---------------------------------------------------------------------------

const isFolder = (f) => f.mimeType === FOLDER;
const folderNamed = (items, name) => items.find((f) => isFolder(f) && norm(f.name) === name);

async function syncPeriod(client, period, dir, log) {
  const items = await client.list(period.id, ` (dossier ${period.name})`);
  const stats = { period: period.name, students: 0, admins: 0, photos: 0, courses: 0, pdfs: 0 };
  fs.mkdirSync(dir, { recursive: true });

  // 1) Feuilles etudiants / direction
  for (const [sheetName, columns] of Object.entries(SHEET_COLUMNS)) {
    const file = items.find((f) => !isFolder(f) && norm(stripExt(f.name)) === sheetName);
    if (!file) {
      log(
        `   ! [${period.name}] fichier "${sheetName}" introuvable (Excel .xlsx ou Google Sheet) : liste vide utilisee. ` +
          `Fichiers vus dans ce dossier : ${items.map((f) => f.name).join(", ") || "(aucun)"}`
      );
      fs.writeFileSync(path.join(dir, `${sheetName}.json`), "[]\n");
      continue;
    }
    const records = await sheetToRecords(
      await client.download(file),
      `[${period.name}] ${file.name}`,
      columns,
      (m) => log(`   ! ${m}`)
    );
    fs.writeFileSync(path.join(dir, `${sheetName}.json`), JSON.stringify(records, null, 1) + "\n");
    if (sheetName === "sheet_etudiant") stats.students = records.length;
    else stats.admins = records.length;
  }

  // 2) Photos : photo/<Filiere>/<ID>.jpg et photo_group.png
  const photoDir = folderNamed(items, "photo");
  if (!photoDir) {
    log(`   ! [${period.name}] pas de dossier "photo" (le site utilisera le placeholder pour les photos)`);
  } else {
    for (const fil of (await client.list(photoDir.id)).filter(isFolder)) {
      const files = (await client.list(fil.id)).filter((f) => !isFolder(f) && /\.(jpe?g|png)$/i.test(f.name));
      await mapLimit(files, 4, async (f) => {
        const dest = path.join(dir, "photo", safeName(fil.name), safeName(f.name));
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, await client.download(f));
        stats.photos++;
      });
    }
  }

  // 3) Cours : cours/<Filiere>/<Cours>/<annee>/support.pdf + metadata.json
  const coursDir = folderNamed(items, "cours");
  if (coursDir) {
    for (const fil of (await client.list(coursDir.id)).filter(isFolder)) {
      for (const cours of (await client.list(fil.id)).filter(isFolder)) {
        for (const annee of (await client.list(cours.id)).filter(isFolder)) {
          const files = (await client.list(annee.id)).filter(
            (f) => !isFolder(f) && /^(support\.pdf|metadata\.json)$/i.test(f.name)
          );
          const dest = path.join(dir, "cours", safeName(fil.name), safeName(cours.name), safeName(annee.name));
          fs.mkdirSync(dest, { recursive: true });
          await mapLimit(files, 4, async (f) => {
            fs.writeFileSync(path.join(dest, f.name.toLowerCase()), await client.download(f));
            if (/\.pdf$/i.test(f.name)) stats.pdfs++;
          });
          stats.courses++;
        }
      }
    }
  }
  return stats;
}

/**
 * Telecharge toute l'archive dans `outDir`. Ecrit d'abord dans un dossier
 * temporaire puis le substitue : en cas d'erreur en cours de route, l'ancien
 * contenu de `outDir` n'est pas touche.
 */
export async function syncDrive({ client, rootId, outDir, log = console.log }) {
  const tmp = `${outDir}.tmp`;
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  try {
    const root = await client.list(rootId, " (dossier racine : verifie DRIVE_ROOT_FOLDER_ID)");
    const periods = root.filter((f) => isFolder(f) && PERIOD_RE.test(f.name));
    if (periods.length === 0) {
      throw new SyncError(
        'Aucun dossier de promotion (nom du type "2024-2025") dans le dossier racine.\n' +
          `   Contenu vu : ${root.map((f) => f.name).join(", ") || "(vide)"}`
      );
    }
    const ignored = root.filter((f) => !periods.includes(f));
    if (ignored.length) log(`   (ignore a la racine : ${ignored.map((f) => f.name).join(", ")})`);

    const all = [];
    for (const period of periods) {
      log(`-> ${period.name}`);
      const s = await syncPeriod(client, period, path.join(tmp, safeName(period.name)), log);
      log(`   ${s.students} etudiant(s), ${s.admins} membre(s) de la direction, ${s.photos} photo(s), ${s.courses} cours (${s.pdfs} PDF)`);
      all.push(s);
    }
    fs.rmSync(outDir, { recursive: true, force: true });
    fs.renameSync(tmp, outDir);
    return all;
  } catch (e) {
    fs.rmSync(tmp, { recursive: true, force: true });
    throw e;
  }
}

/** Affiche l'arborescence vue sur Drive (sans rien telecharger). */
export async function printTree(client, rootId, log = console.log, depth = 0, maxDepth = 6) {
  for (const f of await client.list(rootId)) {
    const size = f.size ? `  (${f.size} o)` : "";
    log(`${"  ".repeat(depth)}${isFolder(f) ? "[dossier] " : ""}${f.name}${f.mimeType === GSHEET ? "  (Google Sheet)" : size}`);
    if (isFolder(f) && depth < maxDepth) await printTree(client, f.id, log, depth + 1, maxDepth);
  }
}

// ---------------------------------------------------------------------------
// Ligne de commande
// ---------------------------------------------------------------------------

export function parseFolderId(value) {
  const m = String(value ?? "").match(/folders\/([A-Za-z0-9_-]+)/);
  return (m ? m[1] : String(value ?? "").trim()) || "";
}

async function main() {
  try {
    loadEnv();
    const creds = loadCredentials();
    const rootId = parseFolderId(process.env.DRIVE_ROOT_FOLDER_ID);
    if (!rootId) {
      throw new SyncError("DRIVE_ROOT_FOLDER_ID est vide : indique l'id (ou l'URL) du dossier racine de l'archive sur Drive.");
    }
    const client = createClient({ token: await getAccessToken(creds), apiBase: process.env.DRIVE_API_BASE || DEFAULT_API });

    if (process.argv.includes("--list")) {
      console.log(`Contenu vu par ${creds.email} :\n`);
      await printTree(client, rootId);
      return;
    }
    const outDir = path.resolve(process.env.DRIVE_DATA_DIR || ".drive-data");
    console.log(`Synchronisation Google Drive -> ${outDir}`);
    const stats = await syncDrive({ client, rootId, outDir });
    console.log(`\nOK : ${stats.length} promotion(s) synchronisee(s).`);
  } catch (e) {
    if (e instanceof SyncError) {
      console.error(`\nERREUR : ${e.message}\n`);
      process.exit(1);
    }
    throw e;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
