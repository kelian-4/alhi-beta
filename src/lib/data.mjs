import fs from "node:fs";
import path from "node:path";
import { cleanLabel, filiereLabel } from "./labels.mjs";

export const PLACEHOLDER_PHOTO = "placeholder.png";
export const FILIERE_NON_RENSEIGNEE = "Filiere non renseignee";

export function getDataRoot() {
  return process.env.ARCHIVE_DATA_ROOT
    ? path.resolve(process.env.ARCHIVE_DATA_ROOT)
    : path.resolve(process.cwd(), "fixtures");
}

export function loadPeriods(root = getDataRoot()) {
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== "invalid")
    .map((d) => d.name)
    .sort();
}

function readJsonOrEmpty(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, "utf-8");
  return JSON.parse(raw);
}

const NOT_A_SUPPORT = /^((metadata|liens)\.json|placeholder(\..+)?|\..*)$/i;
const EXTENSION = /\.([A-Za-z0-9]{1,5})$/;

function describe(name) {
  const m = name.match(EXTENSION);
  return {
    nom: cleanLabel(name.replace(EXTENSION, "")),
    ext: m ? m[1].toLowerCase() : "",
  };
}

function readMeta(dir) {
  const metaPath = path.join(dir, "metadata.json");
  return fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, "utf-8")) : {};
}

function supportsIn(dir, root) {
  const local = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && !NOT_A_SUPPORT.test(e.name))
    .map((e) => ({ ...describe(e.name), relPath: path.relative(root, path.join(dir, e.name)) }));
  const linksPath = path.join(dir, "liens.json");
  const remote = fs.existsSync(linksPath)
    ? JSON.parse(fs.readFileSync(linksPath, "utf-8")).map((l) => ({ ...describe(l.name), url: l.url }))
    : [];
  return [...local, ...remote].sort((x, y) => x.nom.localeCompare(y.nom, "fr", { numeric: true }));
}

export function loadCoursesForPeriod(periodDir, root = getDataRoot()) {
  const coursesRoot = path.join(periodDir, "cours");
  const courses = [];
  if (!fs.existsSync(coursesRoot)) return courses;

  const subdirs = (dir) => fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory());

  for (const filiereDir of subdirs(coursesRoot)) {
    const filiere = filiereDir.name;
    for (const coursDir of subdirs(path.join(coursesRoot, filiere))) {
      const nomCours = coursDir.name;
      const coursPath = path.join(coursesRoot, filiere, nomCours);
      const courseMeta = readMeta(coursPath);
      const entry = (annee, dir, meta) => ({
        filiere,
        nomCours,
        annee,
        intitule: meta.intitule || courseMeta.intitule || cleanLabel(nomCours),
        volumeHoraire: meta.volumeHoraire ?? courseMeta.volumeHoraire ?? null,
        supports: supportsIn(dir, root),
      });

      const direct = supportsIn(coursPath, root);
      const anneeDirs = subdirs(coursPath);
      if (direct.length > 0 || anneeDirs.length === 0) {
        courses.push(entry("", coursPath, courseMeta));
      }
      for (const anneeDir of anneeDirs) {
        const anneePath = path.join(coursPath, anneeDir.name);
        courses.push(entry(anneeDir.name, anneePath, readMeta(anneePath)));
      }
    }
  }
  return courses;
}

export function loadPeriodData(period, root = getDataRoot()) {
  const periodDir = path.join(root, period);
  const students = readJsonOrEmpty(path.join(periodDir, "sheet_etudiant.json"));
  const admins = readJsonOrEmpty(path.join(periodDir, "sheet_admin.json"));
  const courses = loadCoursesForPeriod(periodDir);

  const photoDir = path.join(periodDir, "photo");
  const filieres = fs.existsSync(photoDir)
    ? fs
        .readdirSync(photoDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
    : [];

  function photoPathFor(id, filiere) {
    if (!id) return PLACEHOLDER_PHOTO;
    const p = path.join(photoDir, filiere ?? "", `${id}.jpg`);
    return fs.existsSync(p) ? path.relative(root, p) : PLACEHOLDER_PHOTO;
  }
  function groupPhotoPathFor(filiere) {
    if (filiere === FILIERE_NON_RENSEIGNEE) return PLACEHOLDER_PHOTO;
    const p = path.join(photoDir, filiere, "photo_group.png");
    return fs.existsSync(p) ? path.relative(root, p) : PLACEHOLDER_PHOTO;
  }

  const studentsWithPhotos = students.map((s) => ({
    ...s,
    photoPath: photoPathFor(s.ID, s.Filiere),
  }));

  const filiereOf = (s) => (s.Filiere ? String(s.Filiere) : FILIERE_NON_RENSEIGNEE);
  const allFilieres = [
    ...new Set([...filieres, ...studentsWithPhotos.map(filiereOf)]),
  ].sort((a, b) => a.localeCompare(b));

  const filiereGroups = allFilieres.map((f) => ({
    filiere: f,
    groupPhotoPath: groupPhotoPathFor(f),
    students: studentsWithPhotos.filter((s) => filiereOf(s) === f),
  }));

  return {
    period,
    students: studentsWithPhotos,
    admins,
    courses,
    filiereGroups,
  };
}

export function loadAllCourses(root = getDataRoot()) {
  const periods = loadPeriods(root);
  const all = [];
  for (const period of periods) {
    const { courses } = loadPeriodData(period, root);
    for (const c of courses) {
      all.push({ ...c, period });
    }
  }
  return all;
}

export function safeLink(url) {
  return typeof url === "string" && /^(https:\/\/[^\s"'<>\\]+|\/(?!\/)[^\s"'<>\\]*)$/.test(url) ? url : null;
}

export function loadCourseEntries({ root = getDataRoot(), base = "" } = {}) {
  return loadAllCourses(root).map((c) => ({
    filiere: c.filiere,
    filiereLabel: filiereLabel(c.filiere),
    intitule: c.intitule,
    annee: c.annee,
    period: c.period,
    volumeHoraire: c.volumeHoraire,
    supports: c.supports
      .map((f) => {
        const url = safeLink(f.url) ?? (f.relPath ? `${base}/data/${f.relPath.split(/[\\/]/).map(encodeURIComponent).join("/")}` : null);
        return url ? { nom: f.nom, ext: f.ext, url } : null;
      })
      .filter(Boolean),
  }));
}
