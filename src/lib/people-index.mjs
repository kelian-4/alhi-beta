import { filiereLabel } from "./labels.mjs";

export function normalize(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function fullName(person) {
  return [person.Prenom, person.Nom]
    .map((part) => String(part ?? "").trim())
    .filter(Boolean)
    .join(" ");
}

export function peopleOf(data) {
  const entries = [];
  const push = (entry) => {
    if (!entry.nom) return;
    const index = entries.length;
    entries.push({ ...entry, index, anchor: `personne-${index}`, haystack: normalize(`${entry.nom} ${entry.detail}`) });
  };
  for (const group of data.filiereGroups) {
    for (const student of group.students) {
      push({ kind: "etudiant", nom: fullName(student), detail: filiereLabel(group.filiere), ref: student });
    }
  }
  for (const admin of data.admins) {
    push({ kind: "direction", nom: fullName(admin), detail: String(admin.Poste ?? "").trim(), ref: admin });
  }
  return entries;
}

export function buildSearchIndex(periods) {
  return periods.flatMap(({ id, data }) =>
    peopleOf(data).map((entry) => ({ p: id, a: entry.anchor, n: entry.nom, d: entry.detail, k: entry.kind, h: entry.haystack })),
  );
}

export const SEARCH_MIN = 2;
export const SEARCH_LIMIT = 12;

export function searchIndex(index, query, limit = SEARCH_LIMIT) {
  const q = normalize(query.trim());
  if (q.length < SEARCH_MIN) return [];
  return index.filter((entry) => entry.h.includes(q)).slice(0, limit);
}
