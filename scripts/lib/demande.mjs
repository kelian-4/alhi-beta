import { ALLOWED_LICENSES, GROUPS } from "./assets.mjs";

export const GROUPES_DEMANDE = ["tous", ...GROUPS];
const KEYS = ["groupe", "ecrire", "recherche", "url_personnage", "licence_personnage", "auteur_personnage", "source_personnage", "numero"];

function text(value, label, max) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new Error(`${label} doit etre un texte`);
  if (/[\r\n\0]/.test(value)) throw new Error(`${label} ne doit pas contenir de saut de ligne`);
  if (value.length > max) throw new Error(`${label} est trop long`);
  return value.trim();
}

export function parseDemande(raw) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) throw new Error("la demande doit etre un objet");
  for (const key of Object.keys(raw)) if (!KEYS.includes(key)) throw new Error(`champ inconnu : ${key}`);
  const groupe = raw.groupe ?? "tous";
  if (!GROUPES_DEMANDE.includes(groupe)) throw new Error(`groupe inconnu : ${String(groupe).slice(0, 30)}`);
  const ecrire = raw.ecrire ?? false;
  if (typeof ecrire !== "boolean") throw new Error("ecrire doit etre vrai ou faux");
  const recherche = raw.recherche ?? false;
  if (typeof recherche !== "boolean") throw new Error("recherche doit etre vrai ou faux");
  if (recherche && ecrire) throw new Error("recherche et ecrire ne peuvent pas etre actives ensemble");
  const licence = text(raw.licence_personnage, "licence_personnage", 20) || "CC0-1.0";
  if (!ALLOWED_LICENSES[licence]) throw new Error("licence_personnage non autorisee");
  if (raw.numero !== undefined && !Number.isInteger(raw.numero)) throw new Error("numero doit etre un entier");
  return {
    groupe,
    ecrire,
    recherche,
    url_personnage: text(raw.url_personnage, "url_personnage", 500),
    licence_personnage: licence,
    auteur_personnage: text(raw.auteur_personnage, "auteur_personnage", 120),
    source_personnage: text(raw.source_personnage, "source_personnage", 500),
  };
}

export function demandeFromEnv(env) {
  const flag = env.INPUT_ECRIRE;
  return parseDemande({
    groupe: env.INPUT_GROUPE || "tous",
    ecrire: flag === "true" ? true : flag === "false" || flag === undefined || flag === "" ? false : flag,
    recherche: env.INPUT_RECHERCHE === "true",
    url_personnage: env.INPUT_URL_PERSONNAGE ?? "",
    licence_personnage: env.INPUT_LICENCE_PERSONNAGE || "CC0-1.0",
    auteur_personnage: env.INPUT_AUTEUR_PERSONNAGE ?? "",
    source_personnage: env.INPUT_SOURCE_PERSONNAGE ?? "",
  });
}

export function outputLines(demande) {
  return Object.entries(demande).map(([key, value]) => `${key}=${value}`);
}
