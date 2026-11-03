import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { getDataRoot, loadPeriodData, loadPeriods, PLACEHOLDER_PHOTO } from "./data.mjs";
import { filiereLabel, filiereLabelEn } from "./labels.mjs";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export const WALL_COLORS = ["#d0c4ac", "#b6c1a7", "#b1afa9"];
export const FRAME_BOX = {
  portrait: { width: 0.42, height: 0.52 },
  group: { width: 1.5, height: 1 },
  hall: { width: 1.7, height: 1.1 },
};
const FALLBACK_RATIO = { portrait: 3 / 4, group: 3 / 2, hall: 3 / 2 };

export const BRAND_PAINTINGS = [
  {
    file: "hero-statues.webp",
    title: { fr: "Mémorial académique", en: "Academic memorial" },
    author: { fr: "Archive de l'African Leadership Institute", en: "Archive of the African Leadership Institute" },
    description: {
      fr: "La mémoire académique et humaine de nos promotions.",
      en: "The academic and human memory of our classes.",
    },
  },
  {
    file: "institution.webp",
    title: { fr: "Bâtir l'excellence et le leadership en Afrique", en: "Building excellence and leadership in Africa" },
    author: { fr: "L'institution et sa vocation", en: "The institution and its mission" },
    description: {
      fr: "Statue de marbre observant l'horizon à la longue-vue.",
      en: "A marble statue gazing at the horizon through a spyglass.",
    },
  },
  {
    file: "archives.webp",
    title: { fr: "Un registre pérenne de notre trajectoire", en: "A lasting record of our journey" },
    author: { fr: "Patrimoine et transmission", en: "Heritage and transmission" },
    description: {
      fr: "Main de marbre tenant un compas au-dessus d'un rouleau.",
      en: "A marble hand holding a compass above a scroll.",
    },
  },
  {
    file: "communaute.webp",
    title: { fr: "Gardiens et héritiers d'une vision partagée", en: "Guardians and heirs of a shared vision" },
    author: { fr: "Aux membres de la communauté", en: "To the members of the community" },
    description: {
      fr: "Sphère armillaire sur un piédestal de marbre.",
      en: "An armillary sphere on a marble pedestal.",
    },
  },
  {
    file: "band.webp",
    title: { fr: "African Leadership Institute", en: "African Leadership Institute" },
    author: { fr: "Depuis 2024", en: "Since 2024" },
  },
];
const DIRECTION = { id: "direction", name: { fr: "Direction", en: "Administration" } };
const GROUP_TITLE = { fr: "Photo de groupe", en: "Group photo" };

const round = (value) => Math.round(value * 1000) / 1000;

export function fitBox(kind, size) {
  const box = FRAME_BOX[kind];
  const known = size && size.width > 0 && size.height > 0;
  const ratio = known ? size.width / size.height : FALLBACK_RATIO[kind];
  let width = box.width;
  let height = width / ratio;
  if (height > box.height) {
    height = box.height;
    width = height * ratio;
  }
  return { width: round(width), height: round(height) };
}

async function imageSize(root, relPath) {
  const file =
    relPath === PLACEHOLDER_PHOTO
      ? path.join(PROJECT_ROOT, "assets", PLACEHOLDER_PHOTO)
      : path.join(root, relPath);
  try {
    const { width, height, orientation } = await sharp(file).metadata();
    if (!width || !height) return null;
    return orientation >= 5 ? { width: height, height: width } : { width, height };
  } catch {
    return null;
  }
}

const byName = (a, b) =>
  String(a.Nom ?? "").localeCompare(String(b.Nom ?? ""), "fr", { sensitivity: "base" }) ||
  String(a.Prenom ?? "").localeCompare(String(b.Prenom ?? ""), "fr", { sensitivity: "base" });

const fullName = (person) => `${person.Prenom ?? ""} ${person.Nom ?? ""}`.replace(/\s+/g, " ").trim();

function texts(title, author, description) {
  const entry = (lang) => {
    const out = { title };
    const a = typeof author === "object" ? author[lang] : author;
    if (a) out.author = a;
    if (description) out.description = description;
    return out;
  };
  return { fr: entry("fr"), en: entry("en") };
}

export async function buildPeriodCatalog(period, { root = getDataRoot(), base = "" } = {}) {
  const data = loadPeriodData(period, root);
  const url = (rel) => `${base}/data/${encodeURI(rel)}`;
  const sections = [];
  const artworks = [];

  for (const group of data.filiereGroups) {
    if (group.students.length === 0) continue;
    const section = {
      id: `filiere:${group.filiere}`,
      name: { fr: filiereLabel(group.filiere), en: filiereLabelEn(group.filiere) },
      wall: WALL_COLORS[sections.length % WALL_COLORS.length],
    };
    sections.push(section);

    const groupSize = fitBox("group", await imageSize(root, group.groupPhotoPath));
    artworks.push({
      id: `${period}/${section.id}/groupe`,
      texts: { fr: { title: GROUP_TITLE.fr, author: section.name.fr }, en: { title: GROUP_TITLE.en, author: section.name.en } },
      section: section.id,
      image: url(group.groupPhotoPath),
      ...groupSize,
    });

    const students = [...group.students].sort(byName);
    for (const [index, student] of students.entries()) {
      const title = fullName(student);
      if (!title) continue;
      const size = fitBox("portrait", await imageSize(root, student.photoPath));
      artworks.push({
        id: `${period}/${section.id}/${student.ID || `sans-id-${index}`}`,
        texts: texts(title, section.name, student.Description),
        section: section.id,
        image: url(student.photoPath),
        ...size,
      });
    }
  }

  const admins = [...data.admins].sort(byName).filter((admin) => fullName(admin));
  if (admins.length > 0) {
    sections.push({ ...DIRECTION, wall: WALL_COLORS[sections.length % WALL_COLORS.length] });
    admins.forEach((admin, index) => {
      artworks.push({
        id: `${period}/${DIRECTION.id}/${index}`,
        texts: texts(fullName(admin), admin.Poste, admin.Description),
        section: DIRECTION.id,
        ...fitBox("portrait", null),
      });
    });
  }

  return { id: period, label: period, sections, artworks };
}

export async function buildHallCatalog({ base = "", brandDir = path.join(PROJECT_ROOT, "public", "brand") } = {}) {
  const paintings = [];
  for (const brand of BRAND_PAINTINGS) {
    const size = fitBox("hall", await imageSize(brandDir, brand.file));
    const entry = (lang) => {
      const out = { title: brand.title[lang], author: brand.author[lang] };
      if (brand.description) out.description = brand.description[lang];
      return out;
    };
    paintings.push({
      id: `hall/${brand.file.replace(/\.[^.]+$/, "")}`,
      texts: { fr: entry("fr"), en: entry("en") },
      section: "hall",
      image: `${base}/brand/${brand.file}`,
      ...size,
    });
  }
  return { paintings };
}

export async function buildMuseumCatalog({ root = getDataRoot(), base = "", brandDir } = {}) {
  const periods = [];
  for (const period of loadPeriods(root)) periods.push(await buildPeriodCatalog(period, { root, base }));
  return { periods, hall: await buildHallCatalog({ base, brandDir }) };
}
