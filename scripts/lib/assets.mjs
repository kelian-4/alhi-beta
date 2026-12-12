import crypto from "node:crypto";
import path from "node:path";

export const ALLOWED_HOSTS = ["api.polyhaven.com", "dl.polyhaven.org", "polyhaven.com", "raw.githubusercontent.com", "github.com"];
export const ALLOWED_LICENSES = { "CC0-1.0": "Creative Commons Zero 1.0 (domaine public)", "CC-BY-4.0": "Creative Commons Attribution 4.0 International" };
export const ALLOWED_DESTINATIONS = ["public/textures", "public/models/realiste", "public/models/personnes"];
export const GROUPS = ["textures", "modeles", "personnes"];
export const SOURCES = ["polyhaven-texture", "polyhaven-model", "github", "url"];
export const DEFAULT_GROUPS = ["textures", "modeles"];

export function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

export function assertHttps(url, hosts = ALLOWED_HOSTS) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`adresse invalide : ${String(url).slice(0, 80)}`);
  }
  if (parsed.protocol !== "https:") throw new Error(`adresse non securisee refusee : ${parsed.protocol}//${parsed.host}`);
  if (parsed.username || parsed.password) throw new Error("adresse avec identifiants refusee");
  if (!hosts.some((host) => parsed.hostname === host || parsed.hostname.endsWith(`.${host}`))) throw new Error(`site non autorise : ${parsed.hostname}`);
  return parsed;
}

export function safeJoin(root, ...parts) {
  const base = path.resolve(root);
  for (const part of parts) {
    if (typeof part !== "string" || part === "" || part.includes("\0") || path.isAbsolute(part) || /^[a-zA-Z]:/.test(part)) throw new Error(`chemin refuse : ${String(part).slice(0, 60)}`);
  }
  const target = path.resolve(base, ...parts.map((part) => part.replace(/\\/g, "/")));
  if (target !== base && !target.startsWith(base + path.sep)) throw new Error(`chemin hors du dossier : ${parts.join("/")}`);
  return target;
}

export function assertZipEntries(names, root) {
  if (names.length === 0) throw new Error("archive vide");
  if (names.length > 400) throw new Error(`archive trop grande : ${names.length} fichiers`);
  for (const name of names) safeJoin(root, name);
  return names;
}

export function validateManifest(manifest) {
  const problems = [];
  const ids = new Set();
  if (!manifest || manifest.version !== 1) problems.push("version du manifeste inconnue");
  const budgets = manifest?.budgets ?? {};
  for (const key of ["texturePx", "modelKb", "personKb", "totalMb"]) if (!Number.isFinite(budgets[key]) || budgets[key] <= 0) problems.push(`budget manquant : ${key}`);
  for (const group of GROUPS) {
    const list = manifest?.groups?.[group];
    if (!Array.isArray(list)) {
      problems.push(`groupe manquant : ${group}`);
      continue;
    }
    for (const entry of list) {
      const label = `${group}/${entry?.id ?? "?"}`;
      if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(entry?.id ?? "")) problems.push(`${label} : identifiant invalide`);
      if (ids.has(`${group}/${entry?.id}`)) problems.push(`${label} : identifiant en double`);
      ids.add(`${group}/${entry?.id}`);
      if (!SOURCES.includes(entry?.source)) problems.push(`${label} : source inconnue`);
      if (!ALLOWED_DESTINATIONS.some((dest) => entry?.destination === dest)) problems.push(`${label} : destination non autorisee`);
      if (entry?.source === "polyhaven-texture" || entry?.source === "polyhaven-model") {
        if (entry.ids !== undefined && (!Array.isArray(entry.ids) || entry.ids.some((id) => !/^[A-Za-z0-9_]{3,60}$/.test(id)))) problems.push(`${label} : liste d'identifiants invalide`);
        if (!Array.isArray(entry.search) || entry.search.length === 0 || entry.search.some((term) => typeof term !== "string" || term.length < 3)) problems.push(`${label} : termes de recherche manquants`);
        if (entry.license !== "CC0-1.0") problems.push(`${label} : Poly Haven doit etre CC0-1.0`);
      }
      if (entry?.source === "github") {
        if (!/^(?!\.)[A-Za-z0-9_.-]+\/(?!\.)[A-Za-z0-9_.-]+$/.test(entry.repo ?? "")) problems.push(`${label} : depot invalide`);
        if (!/^[0-9a-f]{40}$/.test(entry.ref ?? "")) problems.push(`${label} : l'empreinte du commit (40 caracteres) est obligatoire, pas une branche`);
        const safeFile = (file) => typeof file === "string" && /^[A-Za-z0-9_./-]+$/.test(file) && !file.split("/").some((part) => part === ".." || part === "." || part === "");
        if (!Array.isArray(entry.files) || entry.files.length === 0 || entry.files.length > 12 || !entry.files.every((file) => safeFile(file) && file.endsWith(".glb"))) problems.push(`${label} : liste de fichiers GLB invalide (1 a 12)`);
        if (!safeFile(entry.licenseFile)) problems.push(`${label} : fichier de licence invalide`);
        if (typeof entry.licenseMarker !== "string" || entry.licenseMarker.length < 3 || entry.licenseMarker.length > 60) problems.push(`${label} : texte de licence a verifier manquant`);
        if (typeof entry.author !== "string" || entry.author === "" || typeof entry.title !== "string" || entry.title === "") problems.push(`${label} : titre et auteur obligatoires`);
        try {
          assertHttps(entry.page, ["github.com"]);
        } catch (error) {
          problems.push(`${label} : ${error.message}`);
        }
      }
      if (!ALLOWED_LICENSES[entry?.license]) problems.push(`${label} : licence non autorisee`);
    }
  }
  return problems;
}

const stem = (word) => (word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word);

export function matchesTerm(haystack, term) {
  const wanted = stem(term.toLowerCase());
  return haystack.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).some((word) => stem(word).startsWith(wanted));
}

export function rankPolyHaven(list, { search, exclude = [], limit = 1 }) {
  return Object.entries(list ?? {})
    .map(([id, info]) => ({ id, info, haystack: [id, info?.name ?? "", ...(info?.categories ?? [])].join(" ") }))
    .filter(({ haystack }) => search.every((term) => matchesTerm(haystack, term)) && !exclude.some((term) => matchesTerm(haystack, term)))
    .sort((a, b) => (b.info?.download_count ?? 0) - (a.info?.download_count ?? 0) || a.id.localeCompare(b.id))
    .slice(0, limit)
    .map(({ id, info }) => ({ id, name: info?.name ?? id, authors: Object.keys(info?.authors ?? {}), downloads: info?.download_count ?? 0, categories: info?.categories ?? [], dimensions: info?.dimensions ?? null }));
}

export function pickCandidates(list, entry, limit) {
  const chosen = [];
  for (const id of entry.ids ?? []) {
    const info = list?.[id];
    if (info && !chosen.some((item) => item.id === id)) chosen.push({ id, name: info.name ?? id, authors: Object.keys(info.authors ?? {}), downloads: info.download_count ?? 0, categories: info.categories ?? [], dimensions: info.dimensions ?? null });
  }
  for (const item of rankPolyHaven(list, { search: entry.search, exclude: entry.exclude, limit: limit + chosen.length })) if (!chosen.some((other) => other.id === item.id)) chosen.push(item);
  return chosen.slice(0, limit);
}

export function textureMeta(pick) {
  const raw = Array.isArray(pick.dimensions) ? pick.dimensions : [];
  const meters = raw.length > 0 && raw.every((value) => Number.isFinite(value) && value > 0) ? Math.round((Math.max(...raw) / 1000) * 1000) / 1000 : null;
  return { id: pick.id, meters: meters !== null && meters >= 0.1 && meters <= 8 ? meters : null };
}

export function describeCandidates(candidates) {
  return candidates.map((item) => `${item.id} [${item.categories.join("/")}] ${item.downloads}`).join(" ; ");
}

export function pickModelFiles(files, resolution) {
  const entry = files?.gltf?.[resolution]?.gltf;
  if (!entry?.url) return null;
  const includes = Object.entries(entry.include ?? {}).map(([relative, file]) => ({ relative, url: file.url, size: file.size ?? 0 }));
  return { url: entry.url, size: entry.size ?? 0, includes };
}

export function pickTextureFiles(files, resolution) {
  const map = (key) => {
    const variant = files?.[key]?.[resolution];
    const file = variant?.jpg ?? variant?.png;
    return file?.url ? { url: file.url, size: file.size ?? 0 } : null;
  };
  const color = map("Diffuse");
  if (!color) return null;
  return { color, normal: map("nor_gl"), roughness: map("Rough") };
}

export function rawUrl(repo, ref, file) {
  if (!/^(?!\.)[A-Za-z0-9_.-]+\/(?!\.)[A-Za-z0-9_.-]+$/.test(repo) || !/^[0-9a-f]{40}$/.test(ref)) throw new Error("depot ou empreinte invalide");
  safeJoin("/racine", file);
  return `https://raw.githubusercontent.com/${repo}/${ref}/${file.split("/").map(encodeURIComponent).join("/")}`;
}

export function glbInfo(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 28) throw new Error("fichier trop court pour un GLB");
  if (buffer.toString("ascii", 0, 4) !== "glTF") throw new Error("ce n'est pas un fichier GLB");
  const version = buffer.readUInt32LE(4);
  if (version !== 2) throw new Error(`version glTF ${version} non geree`);
  if (buffer.readUInt32LE(8) > buffer.length) throw new Error("GLB tronque");
  const jsonLength = buffer.readUInt32LE(12);
  if (buffer.toString("ascii", 16, 20) !== "JSON" || 20 + jsonLength > buffer.length) throw new Error("bloc JSON du GLB invalide");
  let json;
  try {
    json = JSON.parse(buffer.toString("utf8", 20, 20 + jsonLength));
  } catch {
    throw new Error("JSON du GLB illisible");
  }
  return {
    bytes: buffer.length,
    meshes: (json.meshes ?? []).length,
    nodes: (json.nodes ?? []).length,
    skins: (json.skins ?? []).length,
    animations: (json.animations ?? []).length,
    images: (json.images ?? []).length,
    extensionsRequired: json.extensionsRequired ?? [],
  };
}

export function checkModel(info, { maxKb, needSkin = false, needAnimation = false }) {
  const problems = [];
  if (info.meshes === 0) problems.push("aucun maillage");
  if (info.bytes > maxKb * 1024) problems.push(`trop lourd : ${Math.round(info.bytes / 1024)} Ko pour ${maxKb} Ko au maximum`);
  if (needSkin && info.skins === 0) problems.push("pas de squelette");
  if (needAnimation && info.animations === 0) problems.push("pas d'animation");
  const risky = info.extensionsRequired.filter((name) => !["KHR_materials_pbrSpecularGlossiness", "KHR_texture_transform", "KHR_materials_emissive_strength", "KHR_materials_ior", "KHR_materials_specular", "KHR_materials_clearcoat", "KHR_materials_sheen", "KHR_materials_transmission", "KHR_materials_volume", "EXT_texture_webp"].includes(name));
  if (risky.length > 0) problems.push(`extensions non gerees : ${risky.join(", ")}`);
  return problems;
}

export function licenseText(items) {
  const lines = ["Ressources libres telechargees automatiquement par scripts/fetch-assets.mjs.", ""];
  for (const item of items) {
    lines.push(`${item.title}`);
    lines.push(`  Auteur : ${item.authors.length > 0 ? item.authors.join(", ") : "voir la page source"}`);
    lines.push(`  Source : ${item.source}`);
    lines.push(`  Licence : ${ALLOWED_LICENSES[item.license]} (${item.license})`);
    if (item.license === "CC-BY-4.0") lines.push("  Attribution obligatoire : conserver ce credit et indiquer les modifications.");
    lines.push(`  Modifications : ${item.changes}`);
    lines.push("");
  }
  return lines.join("\n");
}

export function mergeLock(lock, id, entry) {
  return { ...lock, [id]: entry };
}

export function budgetState(totalBytes, budgetMb) {
  return { used: Math.round((totalBytes / 1024 / 1024) * 10) / 10, over: totalBytes > budgetMb * 1024 * 1024 };
}

export function reportLine(result) {
  const mark = result.status === "ok" ? "OK" : result.status === "ignore" ? "IGNORE" : "ECHEC";
  return `${mark} | ${result.group}/${result.id} | ${result.detail}`;
}
