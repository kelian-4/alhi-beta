#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import {
  ALLOWED_LICENSES,
  DEFAULT_GROUPS,
  GROUPS,
  assertHttps,
  assertZipEntries,
  budgetState,
  checkModel,
  describeCandidates,
  hostOf,
  glbInfo,
  licenseText,
  mergeLock,
  pickCandidates,
  rawUrl,
  textureMeta,
  pickModelFiles,
  pickTextureFiles,
  reportLine,
  safeJoin,
  sha256,
  validateManifest,
} from "./lib/assets.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.env.RACINE ?? path.join(HERE, ".."));
const GROUPE = process.env.GROUPE ?? "tous";
const USER_AGENT = "ali-archive-asset-fetch (https://github.com/kelian-4/alhi-beta)";
const MAX_DOWNLOAD = 80 * 1024 * 1024;
const RESOLUTION = "1k";
const RECHERCHE = process.env.RECHERCHE === "true";

function isPrivateHost(hostname) {
  return /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|\[::1\])/.test(hostname) || /^172\.(1[6-9]|2\d|3[01])\./.test(hostname) || !hostname.includes(".");
}

async function download(url, { hosts, maxBytes = MAX_DOWNLOAD, asText = false } = {}) {
  const allowed = (target) => (hosts ? assertHttps(target, hosts) : assertHttps(target, [hostOf(target)]));
  allowed(url);
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "*/*" }, signal: AbortSignal.timeout(120000), redirect: "follow" });
      allowed(response.url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const length = Number(response.headers.get("content-length") ?? 0);
      if (length > maxBytes) throw new Error(`fichier trop gros : ${Math.round(length / 1024 / 1024)} Mo`);
      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.length > maxBytes) throw new Error(`fichier trop gros : ${Math.round(buffer.length / 1024 / 1024)} Mo`);
      return asText ? buffer.toString("utf8") : buffer;
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    }
  }
  throw new Error(`telechargement impossible (${hostOf(url)}) : ${lastError.message}`);
}

const polyJson = async (url) => JSON.parse(await download(url, { hosts: ["polyhaven.com"], maxBytes: 20 * 1024 * 1024, asText: true }));

function walk(directory) {
  const found = [];
  for (const name of fs.readdirSync(directory)) {
    const full = path.join(directory, name);
    const stat = fs.lstatSync(full);
    if (stat.isSymbolicLink()) throw new Error(`lien symbolique refuse dans l'archive : ${name}`);
    if (stat.isDirectory()) found.push(...walk(full));
    else found.push(full);
  }
  return found;
}

function extractZip(buffer, directory) {
  const zipPath = path.join(directory, "archive.zip");
  fs.writeFileSync(zipPath, buffer);
  const names = execFileSync("unzip", ["-Z1", zipPath], { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 }).split("\n").filter(Boolean);
  assertZipEntries(names, directory);
  const target = path.join(directory, "contenu");
  fs.mkdirSync(target);
  execFileSync("unzip", ["-q", "-o", "-d", target, zipPath], { stdio: "ignore" });
  return walk(target);
}

async function optimizeModel(source, directory, texturePx) {
  let core;
  let extensions;
  let functions;
  try {
    core = await import("@gltf-transform/core");
    extensions = await import("@gltf-transform/extensions");
    functions = await import("@gltf-transform/functions");
  } catch {
    throw new Error("outils d'optimisation absents (@gltf-transform)");
  }
  const io = new core.NodeIO().registerExtensions(extensions.ALL_EXTENSIONS);
  const document = await io.read(source);
  await document.transform(
    functions.prune(),
    functions.dedup(),
    functions.weld(),
    functions.textureCompress({ encoder: sharp, targetFormat: "webp", resize: [texturePx, texturePx], quality: 80 }),
    functions.prune(),
  );
  return Buffer.from(await io.writeBinary(document));
}

function writeFile(target, buffer) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, buffer);
}

function ok(group, id, detail, bytes, extra = {}) {
  return { group, id, status: "ok", detail, bytes, ...extra };
}

function failure(group, id, detail) {
  return { group, id, status: "echec", detail, bytes: 0 };
}

function search(group, entry, list) {
  const found = pickCandidates(list, { ...entry, ids: [] }, 14);
  return { group, id: entry.id, status: "ok", detail: `RECHERCHE ${entry.search.join("+")} : ${found.length === 0 ? "aucun candidat" : describeCandidates(found)}`, bytes: 0 };
}

async function fetchTexture(entry, context) {
  context.polyTextures ??= await polyJson("https://api.polyhaven.com/assets?t=textures");
  if (RECHERCHE) return search("textures", entry, context.polyTextures);
  const [pick] = pickCandidates(context.polyTextures, entry, 1);
  if (!pick) return failure("textures", entry.id, `aucune texture Poly Haven pour ${entry.search.join(" + ")}`);
  const files = pickTextureFiles(await polyJson(`https://api.polyhaven.com/files/${pick.id}`), RESOLUTION);
  if (!files) return failure("textures", entry.id, `${pick.id} : pas de fichiers ${RESOLUTION}`);
  const px = context.manifest.budgets.texturePx;
  const folder = safeJoin(ROOT, entry.destination, entry.id);
  let total = 0;
  const written = [];
  for (const [name, file, quality] of [["color", files.color, 82], ["normal", files.normal, 90], ["roughness", files.roughness, 80]]) {
    if (!file) continue;
    const input = await download(file.url, { hosts: ["polyhaven.org", "polyhaven.com"] });
    const output = await sharp(input).resize({ width: px, height: px, fit: "inside", withoutEnlargement: true }).webp({ quality, effort: 4 }).toBuffer();
    context.write(safeJoin(folder, `${name}.webp`), output);
    total += output.length;
    written.push(name);
  }
  context.write(safeJoin(folder, "meta.json"), Buffer.from(`${JSON.stringify(textureMeta(pick))}\n`));
  context.write(
    safeJoin(folder, "LICENSE.txt"),
    Buffer.from(licenseText([{ title: `${pick.name} (${pick.id})`, authors: pick.authors, source: `https://polyhaven.com/a/${pick.id}`, license: entry.license, changes: `redimensionne a ${px} px au maximum et converti en WebP` }])),
  );
  return ok("textures", entry.id, `${pick.id} (${pick.downloads} telechargements) : ${written.join(", ")}, ${Math.round(total / 1024)} Ko`, total, { source: `https://polyhaven.com/a/${pick.id}`, license: entry.license, hash: sha256(Buffer.from(pick.id + total)) });
}

async function fetchModel(entry, context) {
  context.polyModels ??= await polyJson("https://api.polyhaven.com/assets?t=models");
  if (RECHERCHE) return [search("modeles", entry, context.polyModels)];
  const picks = pickCandidates(context.polyModels, entry, (entry.count ?? 1) * 3);
  if (picks.length === 0) return [failure("modeles", entry.id, `aucun modele Poly Haven pour ${entry.search.join(" + ")}`)];
  const results = [];
  let kept = 0;
  for (const pick of picks) {
    if (kept >= (entry.count ?? 1)) break;
    const label = `${entry.id}-${kept + 1}`;
    try {
      const files = pickModelFiles(await polyJson(`https://api.polyhaven.com/files/${pick.id}`), RESOLUTION);
      if (!files) {
        results.push({ group: "modeles", id: label, status: "ignore", detail: `${pick.id} : pas de glTF ${RESOLUTION}`, bytes: 0 });
        continue;
      }
      const work = fs.mkdtempSync(path.join(os.tmpdir(), "ali-modele-"));
      try {
        writeFile(safeJoin(work, "scene.gltf"), await download(files.url, { hosts: ["polyhaven.org", "polyhaven.com"] }));
        for (const file of files.includes) writeFile(safeJoin(work, file.relative), await download(file.url, { hosts: ["polyhaven.org", "polyhaven.com"] }));
        const glb = await optimizeModel(path.join(work, "scene.gltf"), work, context.manifest.budgets.texturePx);
        const problems = checkModel(glbInfo(glb), { maxKb: context.manifest.budgets.modelKb });
        if (problems.length > 0) {
          results.push({ group: "modeles", id: label, status: "ignore", detail: `${pick.id} : ${problems.join(" ; ")}`, bytes: 0 });
          continue;
        }
        const folder = safeJoin(ROOT, entry.destination);
        context.write(safeJoin(folder, `${label}.glb`), glb);
        context.licenses.set(safeJoin(folder, "LICENSE.txt"), [...(context.licenses.get(safeJoin(folder, "LICENSE.txt")) ?? []), { title: `${label} : ${pick.name} (${pick.id})`, authors: pick.authors, source: `https://polyhaven.com/a/${pick.id}`, license: entry.license, changes: `converti en GLB, textures reduites a ${context.manifest.budgets.texturePx} px en WebP, donnees inutiles supprimees` }]);
        results.push(ok("modeles", label, `${pick.id} : ${Math.round(glb.length / 1024)} Ko`, glb.length, { source: `https://polyhaven.com/a/${pick.id}`, license: entry.license, hash: sha256(glb) }));
        kept++;
      } finally {
        fs.rmSync(work, { recursive: true, force: true });
      }
    } catch (error) {
      results.push({ group: "modeles", id: label, status: "ignore", detail: `${pick.id} : ${error.message}`, bytes: 0 });
    }
  }
  if (kept === 0) results.push(failure("modeles", entry.id, "aucun modele utilisable parmi les candidats"));
  return results;
}

async function processPeople(buffer, entry, context, meta) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "ali-personnes-"));
  const results = [];
  try {
    const isZip = buffer.subarray(0, 2).toString("ascii") === "PK";
    const files = isZip ? extractZip(buffer, work).filter((file) => /\.(glb|gltf)$/i.test(file)) : [(writeFile(path.join(work, "modele.glb"), buffer), path.join(work, "modele.glb"))];
    if (files.length === 0) return [failure("personnes", entry.id, "aucun fichier GLB ou glTF dans l'archive")];
    let kept = 0;
    for (const file of files.sort().slice(0, 12)) {
      if (kept >= 4) break;
      const base = path.basename(file).replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 36) || "personnage";
      const label = `${entry.id}-${base}`.slice(0, 60);
      try {
        const glb = await optimizeModel(file, work, context.manifest.budgets.texturePx);
        const problems = checkModel(glbInfo(glb), { maxKb: context.manifest.budgets.personKb, needSkin: true });
        if (problems.length > 0) {
          results.push({ group: "personnes", id: label, status: "ignore", detail: problems.join(" ; "), bytes: 0 });
          continue;
        }
        const folder = safeJoin(ROOT, entry.destination);
        context.write(safeJoin(folder, `${base}.glb`), glb);
        context.licenses.set(safeJoin(folder, "LICENSE.txt"), [...(context.licenses.get(safeJoin(folder, "LICENSE.txt")) ?? []), { title: `${base}.glb`, authors: meta.authors, source: meta.source, license: meta.license, changes: `converti et optimise (GLB, textures reduites a ${context.manifest.budgets.texturePx} px en WebP)` }]);
        const info = glbInfo(glb);
        results.push(ok("personnes", label, `${Math.round(glb.length / 1024)} Ko, ${info.skins} squelette(s), ${info.animations} animation(s)`, glb.length, { source: meta.source, license: meta.license, hash: sha256(glb) }));
        kept++;
      } catch (error) {
        results.push({ group: "personnes", id: label, status: "ignore", detail: error.message, bytes: 0 });
      }
    }
    if (kept === 0) results.push(failure("personnes", entry.id, "aucun personnage utilisable (squelette et poids)"));
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  return results;
}

async function fetchGithub(entry, context) {
  if (RECHERCHE) return [{ group: "personnes", id: entry.id, status: "ignore", detail: "recherche : rien a faire", bytes: 0 }];
  const licenseBody = await download(rawUrl(entry.repo, entry.ref, entry.licenseFile), { hosts: ["raw.githubusercontent.com"], maxBytes: 200 * 1024, asText: true });
  if (!licenseBody.includes(entry.licenseMarker)) return [failure("personnes", entry.id, `le texte de licence ne contient pas "${entry.licenseMarker}" : refuse`)];
  const folder = safeJoin(ROOT, entry.destination);
  const results = [];
  const items = [];
  for (const file of entry.files) {
    const base = path.basename(file, ".glb");
    const label = `${entry.id}-${base}`;
    try {
      const buffer = await download(rawUrl(entry.repo, entry.ref, file), { hosts: ["raw.githubusercontent.com"] });
      const info = glbInfo(buffer);
      const problems = checkModel(info, { maxKb: context.manifest.budgets.personKb, needSkin: true, needAnimation: true });
      if (problems.length > 0) {
        results.push({ group: "personnes", id: label, status: "ignore", detail: problems.join(" ; "), bytes: 0 });
        continue;
      }
      context.write(safeJoin(folder, `${entry.id}-${base}.glb`), buffer);
      items.push({ title: `${entry.id}-${base}.glb : ${entry.title}`, authors: [entry.author], source: `${entry.page}/blob/${entry.ref}/${file}`, license: entry.license, changes: "aucune (fichier copie tel quel, empreinte du commit epinglee)" });
      results.push(ok("personnes", label, `${Math.round(buffer.length / 1024)} Ko, ${info.skins} squelette(s), ${info.animations} animation(s)`, buffer.length, { source: entry.page, license: entry.license, hash: sha256(buffer) }));
    } catch (error) {
      results.push({ group: "personnes", id: label, status: "ignore", detail: error.message, bytes: 0 });
    }
  }
  if (items.length === 0) return [...results, failure("personnes", entry.id, "aucun personnage utilisable")];
  context.licenses.set(safeJoin(folder, "LICENSE.txt"), [...(context.licenses.get(safeJoin(folder, "LICENSE.txt")) ?? []), ...items]);
  context.write(safeJoin(folder, `LICENSE-${entry.id}.txt`), Buffer.from(`${entry.title} - ${entry.author}\nSource : ${entry.page} (commit ${entry.ref})\nLicence : ${ALLOWED_LICENSES[entry.license]}\n\n${licenseBody}`));
  return results;
}

async function fetchUrl(entry, context) {
  const url = process.env.URL_PERSONNAGE ?? "";
  if (RECHERCHE) return [{ group: "personnes", id: entry.id, status: "ignore", detail: "recherche : rien a faire", bytes: 0 }];
  if (url === "") return [{ group: "personnes", id: entry.id, status: "ignore", detail: "aucune adresse fournie", bytes: 0 }];
  const license = process.env.LICENCE_PERSONNAGE ?? "";
  const author = (process.env.AUTEUR_PERSONNAGE ?? "").trim();
  const source = process.env.SOURCE_PERSONNAGE ?? "";
  if (!ALLOWED_LICENSES[license]) return [failure("personnes", entry.id, "licence non autorisee ou absente (CC0-1.0 ou CC-BY-4.0)")];
  if (author === "" || author.length > 120) return [failure("personnes", entry.id, "auteur obligatoire")];
  const target = assertHttps(url, [hostOf(url)]);
  assertHttps(source, [hostOf(source)]);
  if (isPrivateHost(target.hostname)) return [failure("personnes", entry.id, "adresse privee refusee")];
  const buffer = await download(url);
  return processPeople(buffer, entry, context, { authors: [author], source, license });
}

async function main() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "assets", "manifest.json"), "utf8"));
  const problems = validateManifest(manifest);
  if (problems.length > 0) {
    console.error(`Manifeste invalide :\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    process.exit(2);
  }
  const groups = GROUPE === "tous" ? DEFAULT_GROUPS : [GROUPE];
  if (!groups.every((group) => GROUPS.includes(group))) {
    console.error(`Groupe inconnu : ${GROUPE}`);
    process.exit(2);
  }
  let totalBytes = 0;
  const context = {
    manifest,
    licenses: new Map(),
    write(target, buffer) {
      writeFile(target, buffer);
    },
  };
  const results = [];
  for (const group of groups) {
    for (const entry of manifest.groups[group]) {
      if (budgetState(totalBytes, manifest.budgets.totalMb).over) {
        results.push({ group, id: entry.id, status: "ignore", detail: "budget total atteint", bytes: 0 });
        continue;
      }
      try {
        const out = entry.source === "polyhaven-texture" ? [await fetchTexture(entry, context)] : entry.source === "polyhaven-model" ? await fetchModel(entry, context) : entry.source === "github" ? await fetchGithub(entry, context) : await fetchUrl(entry, context);
        for (const result of out) {
          totalBytes += result.bytes;
          results.push(result);
        }
      } catch (error) {
        results.push(failure(group, entry.id, error.message));
      }
    }
  }
  for (const [file, items] of RECHERCHE ? [] : context.licenses) context.write(file, Buffer.from(licenseText(items)));
  const lockPath = path.join(ROOT, "assets", "assets.lock.json");
  let lock = fs.existsSync(lockPath) ? JSON.parse(fs.readFileSync(lockPath, "utf8")) : {};
  for (const result of results) if (result.status === "ok") lock = mergeLock(lock, `${result.group}/${result.id}`, { source: result.source, license: result.license, bytes: result.bytes, sha256: result.hash });
  if (!RECHERCHE) writeFile(lockPath, Buffer.from(`${JSON.stringify(lock, null, 2)}\n`));
  const budget = budgetState(totalBytes, manifest.budgets.totalMb);
  const lines = results.map(reportLine);
  const report = [`Rapport de telechargement des ressources libres`, ``, `Groupe : ${GROUPE}`, `Execution : ${process.env.GITHUB_RUN_ID ?? "locale"}`, `Poids ajoute : ${budget.used} Mo sur ${manifest.budgets.totalMb} Mo`, ``, ...lines.map((line) => `- ${line}`), ``].join("\n");
  writeFile(path.join(ROOT, "assets", RECHERCHE ? "recherche.md" : "rapport-telechargement.md"), Buffer.from(RECHERCHE ? report.replace("Rapport de telechargement", "Recherche de candidats") : report));
  for (const [index, result] of results.entries()) {
    const level = result.status === "echec" ? "error" : result.status === "ignore" ? "warning" : "notice";
    console.log(`::${level} title=Ressources ${index + 1}::${lines[index].replace(/[\r\n%]/g, " ").slice(0, 1400)}`);
  }
  console.log(report);
  process.exit(results.some((r) => r.status === "echec") ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
