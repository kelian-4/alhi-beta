import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { getDataRoot, loadPeriodData, loadPeriods, PLACEHOLDER_PHOTO } from "./data.mjs";
import { filiereLabel, filiereLabelEn } from "./labels.mjs";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export const WALL_COLORS = ["#d0c4ac", "#b6c1a7", "#b1afa9", "#d7c9a1", "#9fb4a8", "#c2a98f", "#aab5c4", "#c5b0b8", "#b9c2a0", "#c9b8a3"];
export const FRAME_BOX = {
  portrait: { width: 0.42, height: 0.52 },
  group: { width: 1.5, height: 1 },
  hall: { width: 1.7, height: 1.1 },
  mural: { width: 5.2, height: 2.8 },
  fresco: { width: 6.4, height: 3.4 },
};
const FALLBACK_RATIO = { portrait: 3 / 4, group: 3 / 2, hall: 3 / 2, mural: 3 / 2, fresco: 5 / 2 };
export const OUTSIDE_FILE = "prairie.webp";
export const FRESCO_CAPACITY = 24;
export const CONTRIBUTORS_FILE = path.join(PROJECT_ROOT, "src", "data", "contributors.json");

export const LECTERN_PAGE = { width: 0.64, height: 0.45 };

export const LECTERNS = [
  {
    id: "bienvenue",
    title: { fr: "Archive de l'African Leadership Institute", en: "Archive of the African Leadership Institute" },
    author: { fr: "Mémorial académique", en: "Academic memorial" },
    paragraphs: {
      fr: [
        "La mémoire académique et humaine de nos promotions.",
        "Bienvenue sur l'espace d'archivage officiel de l'ALI. Cet outil préserve le parcours de nos cohortes, la composition de nos équipes d'encadrement et l'ensemble des enseignements dispensés au sein de l'institut depuis sa création en 2024.",
      ],
      en: [
        "The academic and human memory of our classes.",
        "Welcome to the official archive of ALI. This tool preserves the journey of our cohorts, the make-up of our supervisory teams and all the teaching delivered within the institute since its founding in 2024.",
      ],
    },
  },
  {
    id: "institution",
    title: { fr: "Bâtir l'excellence et le leadership en Afrique", en: "Building excellence and leadership in Africa" },
    author: { fr: "L'Institution & sa vocation", en: "The Institution & its mission" },
    paragraphs: {
      fr: [
        "Fondé en 2024, l'African Leadership Institute (ALI) est né d'une ambition claire : doter le continent de leaders intègres, visionnaires et outillés pour relever les défis complexes du XXIe siècle. À travers un modèle pédagogique exigeant qui allie rigueur scientifique, esprit critique et ancrage pratique, l'institut façonne une communauté d'apprenants hautement engagés. Chaque promotion qui franchit nos portes contribue à écrire un chapitre inédit de notre histoire collective, portée par des valeurs d'excellence, d'audace et de responsabilité sociétale.",
      ],
      en: [
        "Founded in 2024, the African Leadership Institute (ALI) was born of a clear ambition: to equip the continent with upright, visionary leaders ready to meet the complex challenges of the 21st century. Through a demanding teaching model that combines scientific rigour, critical thinking and practical grounding, the institute shapes a community of deeply committed learners. Each class that passes through our doors helps write a new chapter of our collective history, driven by values of excellence, boldness and social responsibility.",
      ],
    },
  },
  {
    id: "archives",
    title: { fr: "Un registre pérenne de notre trajectoire", en: "A lasting record of our journey" },
    author: { fr: "Patrimoine & transmission", en: "Heritage & transmission" },
    paragraphs: {
      fr: [
        "Conçu pour soustraire l'histoire de l'école à l'effervescence du quotidien, cet espace d'archivage constitue la mémoire vivante et sécurisée de l'ALI. Clôturé et mis à jour à la fin de chaque année universitaire, il rassemble et protège les éléments fondateurs de notre identité institutionnelle :",
        "01 · Les cohortes d'étudiants. Le trombinoscope exhaustif de chaque promotion, immortalisant les visages, les parcours individuels par filière et les photographies de groupe historiques.",
        "02 · L'administration et la direction. La traçabilité des équipes d'encadrement et de gouvernance qui portent la vision de l'institut au fil des ans.",
        "03 · Le répertoire pédagogique. L'intégralité des supports de cours officiels, documentant précisément l'évolution des programmes, des syllabus et des savoirs dispensés au sein de nos différentes filières.",
      ],
      en: [
        "Designed to shield the school's history from the rush of daily life, this archive is the living, secure memory of ALI. Closed and updated at the end of each academic year, it gathers and protects the founding elements of our institutional identity:",
        "01 · The student cohorts. The exhaustive class directory of each cohort, immortalising faces, individual paths by programme and historic group photographs.",
        "02 · Administration and management. The traceability of the supervisory and governance teams who carry the institute's vision through the years.",
        "03 · The teaching repository. All official course materials, documenting precisely how the programmes, syllabi and knowledge delivered across our various programmes have evolved.",
      ],
    },
  },
  {
    id: "communaute",
    title: { fr: "Gardiens et héritiers d'une vision partagée", en: "Guardians and heirs of a shared vision" },
    author: { fr: "Aux membres de la communauté", en: "To the members of the community" },
    paragraphs: {
      fr: [
        "Que vous soyez un étudiant actuel arpentant les espaces de l'institut, un alumni en quête des souvenirs fondateurs de votre cohorte, ou un membre de l'équipe administrative veillant sur la pérennité de notre mission, cet espace vous est dédié. Les pages que vous vous apprêtez à parcourir témoignent de la somme des efforts, des ambitions et des liens humains indéfectibles qui font battre le cœur de l'ALI. Prenez le temps de mesurer le chemin parcouru : c'est l'histoire vivante de votre propre impact que vous feuilletez ici, gravée pour les générations futures.",
      ],
      en: [
        "Whether you are a current student walking the institute's halls, an alumnus looking for the founding memories of your cohort, or a member of the administrative team watching over the lasting future of our mission, this space is dedicated to you. The pages you are about to explore bear witness to the sum of efforts, ambitions and unbreakable human ties that make ALI's heart beat. Take the time to measure the road travelled: it is the living story of your own impact that you are leafing through here, engraved for future generations.",
      ],
    },
  },
];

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
      role: "group",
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

  const counts = {
    students: artworks.filter((a) => a.role !== "group" && a.section.startsWith("filiere:")).length,
    filieres: sections.filter((section) => section.id.startsWith("filiere:")).length,
    direction: artworks.filter((a) => a.section === DIRECTION.id).length,
    courses: data.courses.length,
  };
  const preface = { fr: prefaceParagraphs(period, "fr"), en: prefaceParagraphs(period, "en") };
  return { id: period, label: period, sections, artworks, book: buildBook(period, counts), preface, counts: { students: counts.students, filieres: counts.filieres } };
}

export function prefaceParagraphs(period, lang) {
  if (lang === "en") {
    return [
      `This book gathers the students and members of the administration of the Africa Leadership Higher Institute who shared the ${period} academic year.`,
      "Behind every name and every face, there is a journey, effort and dreams. These pages keep their trace, so that what they built together does not fade.",
      "We wish them a fine road, and we hope that, wherever they go, they will keep being the pride and the beauty of the school.",
    ];
  }
  return [
    `Ce livre rassemble les étudiants et les membres de l'administration de l'Africa Leadership Higher Institute qui ont partagé l'année universitaire ${period}.`,
    "Derrière chaque nom et chaque visage, il y a un parcours, des efforts et des rêves. Ces pages en gardent la trace, pour que ce qu'ils ont construit ensemble ne s'efface pas.",
    "Nous leur souhaitons une belle route, et nous espérons qu'ils continueront, partout où ils iront, à faire la fierté et la beauté de l'école.",
  ];
}

export function summaryLine(counts, lang) {
  const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
  const parts =
    lang === "en"
      ? [
          counts.students > 0 && plural(counts.students, "student", "students"),
          counts.filieres > 0 && plural(counts.filieres, "programme", "programmes"),
          counts.direction > 0 && plural(counts.direction, "member of the administration", "members of the administration"),
          counts.courses > 0 && plural(counts.courses, "course", "courses"),
        ]
      : [
          counts.students > 0 && plural(counts.students, "étudiant", "étudiants"),
          counts.filieres > 0 && plural(counts.filieres, "filière", "filières"),
          counts.direction > 0 && plural(counts.direction, "membre de la direction", "membres de la direction"),
          counts.courses > 0 && plural(counts.courses, "cours", "cours"),
        ];
  const shown = parts.filter(Boolean);
  return shown.length > 0 ? `${shown.join(" · ")}.` : "";
}

export function buildBook(period, counts) {
  const entry = (lang) => {
    const paragraphs = [...prefaceParagraphs(period, lang), summaryLine(counts, lang)].filter(Boolean);
    return {
      title: lang === "en" ? `Class of ${period}` : `Promotion ${period}`,
      author: lang === "en" ? "The class book" : "Le livre de la promotion",
      description: paragraphs.join("\n\n"),
    };
  };
  return { id: `${period}/livre`, texts: { fr: entry("fr"), en: entry("en") }, section: "hall", role: "book", ...LECTERN_PAGE };
}

export async function buildHallCatalog({ base = "", brandDir = path.join(PROJECT_ROOT, "public", "brand"), contributorsFile = CONTRIBUTORS_FILE } = {}) {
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
      role: "decor",
      ...size,
    });
  }
  const lecterns = LECTERNS.map((lectern) => {
    const entry = (lang) => ({
      title: lectern.title[lang],
      author: lectern.author[lang],
      description: lectern.paragraphs[lang].join("\n\n"),
    });
    return { id: `hall/pupitre-${lectern.id}`, texts: { fr: entry("fr"), en: entry("en") }, section: "hall", ...LECTERN_PAGE };
  });
  const names = JSON.parse(fs.readFileSync(contributorsFile, "utf8"));
  if (names.length > FRESCO_CAPACITY) {
    console.warn(`La fresque des contributeurs est prevue pour ${FRESCO_CAPACITY} noms au plus : ${names.length} dans ${path.relative(PROJECT_ROOT, contributorsFile)}, des noms risquent de ne pas tenir.`);
  }
  const pick = BRAND_PAINTINGS.findIndex((brand) => brand.file === "institution.webp");
  const muralBrand = BRAND_PAINTINGS[pick >= 0 ? pick : 0];
  const muralSource = paintings.find((p) => p.image.endsWith(muralBrand.file));
  const muralSize = fitBox("mural", await imageSize(brandDir, muralBrand.file));
  const mural = { ...muralSource, id: `${muralSource.id}@mural`, ...muralSize };
  const rest = paintings.filter((p) => p !== muralSource);
  const fresco = {
    id: "hall/fresque-contributeurs",
    texts: {
      fr: { title: "Ils ont bâti ce lieu", author: "Les contributeurs du projet", description: names.join("\n\n") },
      en: { title: "They built this place", author: "The project contributors", description: names.join("\n\n") },
    },
    section: "hall",
    role: "decor",
    page: { center: true, columns: 3 },
    ...fitBox("fresco", null),
  };
  return {
    paintings: rest,
    mural,
    fresco,
    lecterns,
    modelsBase: `${base}/models`,
    outsideUrl: `${base}/outside/${OUTSIDE_FILE}`,
  };
}

export const ART_DIR = path.join(PROJECT_ROOT, "public", "art");

export async function buildArtPool({ base = "", artDir = ART_DIR } = {}) {
  const file = path.join(artDir, "oeuvres.json");
  if (!fs.existsSync(file)) return [];
  const works = JSON.parse(fs.readFileSync(file, "utf8")).sort((a, b) => a.file.localeCompare(b.file));
  const pool = [];
  const seen = new Set();
  for (const work of works) {
    if (seen.has(work.file) || !fs.existsSync(path.join(artDir, work.file))) continue;
    seen.add(work.file);
    const size = fitBox("hall", await imageSize(artDir, work.file));
    const entry = { title: work.title, author: work.author };
    pool.push({
      id: `art/${work.file.replace(/\.[^.]+$/, "")}`,
      texts: { fr: entry, en: entry },
      section: "hall",
      image: `${base}/art/${work.file}`,
      role: "decor",
      ...size,
    });
  }
  return pool;
}

export async function buildMuseumCatalog({ root = getDataRoot(), base = "", brandDir, contributorsFile, artDir } = {}) {
  const periods = [];
  for (const period of loadPeriods(root)) periods.push(await buildPeriodCatalog(period, { root, base }));
  return { periods, art: await buildArtPool({ base, artDir }), hall: await buildHallCatalog({ base, brandDir, contributorsFile }) };
}
