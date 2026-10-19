#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadCoursesForPeriod } from "../src/lib/data.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");

const MAX_WARNINGS_SHOWN = 40;

class ValidationError extends Error {}

const text = (v) => String(v ?? "");

function validatePeriod(periodDir, periodLabel) {
  const warnings = [];
  const warn = (type, message) => warnings.push({ type, message: `[${periodLabel}] ${message}` });

  const etuPath = path.join(periodDir, "sheet_etudiant.json");
  if (!fs.existsSync(etuPath)) {
    throw new ValidationError(
      `[${periodLabel}] sheet_etudiant.json introuvable dans ${periodDir}`
    );
  }
  const students = JSON.parse(fs.readFileSync(etuPath, "utf-8"));

  const seenIds = new Map();
  for (const s of students) {
    const id = text(s.ID);
    if (id === "") continue;
    if (seenIds.has(id)) {
      throw new ValidationError(
        `[${periodLabel}] Doublon d'ID dans sheet_etudiant : "${id}" apparait ` +
          `au moins deux fois (ex: ${seenIds.get(id)} et ${s.Nom} ${s.Prenom}). ` +
          `Chaque ID doit etre unique au sein d'une periode.`
      );
    }
    seenIds.set(id, `${s.Nom} ${s.Prenom}`);
  }

  const photoDir = path.join(periodDir, "photo");

  for (const s of students) {
    const id = text(s.ID);
    const filiere = text(s.Filiere);
    const who = `${text(s.Nom)} ${text(s.Prenom)}`.trim() || "(sans nom)";
    if (id === "") {
      warn("photo", `Etudiant sans ID (${who}) : placeholder utilise pour la photo.`);
      continue;
    }
    if (!fs.existsSync(path.join(photoDir, filiere, `${id}.jpg`))) {
      warn(
        "photo",
        `Photo manquante pour "${id}" (${who}, filiere ${filiere || "non renseignee"}) : placeholder utilise. ` +
          `Fichier attendu : photo/${filiere}/${id}.jpg`
      );
    }
  }

  const filieresInSheet = [...new Set(students.map((s) => text(s.Filiere)))].filter((f) => f !== "");
  for (const filiere of filieresInSheet) {
    if (!fs.existsSync(path.join(photoDir, filiere, "photo_group.png"))) {
      warn(
        "photo de groupe",
        `Photo de groupe manquante pour la filiere "${filiere}" : placeholder utilise. ` +
          `Fichier attendu : photo/${filiere}/photo_group.png`
      );
    }
  }

  for (const c of loadCoursesForPeriod(periodDir, path.dirname(periodDir))) {
    if (c.supports.length === 0) {
      const where = [c.filiere, c.nomCours, c.annee].filter(Boolean).join("/");
      warn(
        "support",
        `Aucun support pour le cours "${where}" : aucun lien affiche. Depose les fichiers dans cours/${where}/`
      );
    }
  }

  return warnings;
}

function printWarnings(warnings) {
  const counts = {};
  for (const w of warnings) counts[w.type] = (counts[w.type] ?? 0) + 1;
  const resume = Object.entries(counts)
    .map(([type, n]) => `${n} ${type}`)
    .join(", ");
  console.log(`       ${warnings.length} avertissement(s) : ${resume}`);
  for (const w of warnings.slice(0, MAX_WARNINGS_SHOWN)) console.log(`       AVERTISSEMENT ${w.message}`);
  if (warnings.length > MAX_WARNINGS_SHOWN) {
    console.log(`       ... et ${warnings.length - MAX_WARNINGS_SHOWN} autre(s) avertissement(s).`);
  }
}

function validateAll(root) {
  if (!fs.existsSync(root)) {
    throw new ValidationError(`Dossier de donnees introuvable : ${root}`);
  }
  const periods = fs
    .readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== "invalid")
    .map((d) => d.name);

  if (periods.length === 0) {
    throw new ValidationError(`Aucune periode trouvee dans ${root}`);
  }

  let total = 0;
  for (const period of periods.sort()) {
    const warnings = validatePeriod(path.join(root, period), period);
    console.log(`  OK  ${period}${warnings.length ? "  (donnees incompletes, voir ci-dessous)" : ""}`);
    if (warnings.length) printWarnings(warnings);
    total += warnings.length;
  }
  return total;
}

const EXPECTED = {
  "doublon-id": "bloque",
  "photo-manquante": "photo",
  "photo-groupe-manquante": "photo de groupe",
  "pdf-manquant": "support",
};

function runDemoInvalid() {
  const invalidRoot = path.join(PROJECT_ROOT, "fixtures", "invalid");
  const cases = fs
    .readdirSync(invalidRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  console.log("=== Demonstration du dry-build sur fixtures/invalid ===");
  console.log("    (doublon d'ID : bloque ; donnees incompletes : avertissement, pas de blocage)\n");
  let ok = true;

  for (const caseName of cases) {
    const expected = EXPECTED[caseName];
    process.stdout.write(`Cas "${caseName}" : `);
    if (!expected) {
      console.log("cas inconnu de la demonstration (a ajouter dans EXPECTED)");
      ok = false;
      continue;
    }
    try {
      const warnings = validatePeriod(path.join(invalidRoot, caseName), caseName);
      if (expected === "bloque") {
        console.log("PAS D'ERREUR DETECTEE (probleme : ce cas aurait du bloquer !)");
        ok = false;
      } else if (warnings.some((w) => w.type === expected)) {
        console.log(`AVERTISSEMENT comme attendu, sans blocage\n    -> ${warnings.find((w) => w.type === expected).message}\n`);
      } else {
        console.log(`AUCUN AVERTISSEMENT "${expected}" (probleme : le manque n'est pas signale !)`);
        ok = false;
      }
    } catch (err) {
      if (!(err instanceof ValidationError)) throw err;
      if (expected === "bloque") {
        console.log(`BLOQUE comme attendu\n    -> ${err.message}\n`);
      } else {
        console.log(`BLOQUE A TORT (probleme : ce cas ne doit plus bloquer)\n    -> ${err.message}\n`);
        ok = false;
      }
    }
  }

  if (!ok) {
    console.error("\nLe comportement du dry-build ne correspond pas a l'attendu. Voir ci-dessus.");
    process.exit(1);
  }
  console.log("Le doublon d'ID bloque ; photos et supports de cours manquants sont signales sans bloquer.");
}

function main() {
  const args = process.argv.slice(2);

  if (args.includes("--demo-invalid")) {
    runDemoInvalid();
    return;
  }

  const rootArgIndex = args.indexOf("--root");
  const root =
    rootArgIndex !== -1 && args[rootArgIndex + 1]
      ? path.resolve(args[rootArgIndex + 1])
      : process.env.ARCHIVE_DATA_ROOT
        ? path.resolve(process.env.ARCHIVE_DATA_ROOT)
        : path.join(PROJECT_ROOT, "fixtures");

  console.log(`Dry-build : validation des donnees dans ${root}\n`);
  try {
    const total = validateAll(root);
    console.log(
      total
        ? `\nAucune erreur bloquante, ${total} avertissement(s) : le build continue (placeholders pour ce qui manque).`
        : "\nToutes les periodes sont valides. Le build peut continuer."
    );
  } catch (err) {
    if (err instanceof ValidationError) {
      console.error(`\nECHEC DU DRY-BUILD\n${err.message}\n`);
      console.error("Build interrompu : corrige le probleme ci-dessus avant de relancer.");
      process.exit(1);
    }
    throw err;
  }
}

main();
