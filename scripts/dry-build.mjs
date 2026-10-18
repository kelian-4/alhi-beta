#!/usr/bin/env node
// =============================================================================
// DRY-BUILD — validation de la coherence des donnees avant tout build reel.
// -----------------------------------------------------------------------------
// Les donnees de l'archive peuvent etre INCOMPLETES (photo, PDF, cellule vide) :
// le site affiche alors un placeholder ou rien, et le build continue. Ces
// manques sont listes ici en AVERTISSEMENTS, sans arreter le build.
//
// Seul le DOUBLON D'ID etudiant est bloquant : l'ID sert de cle (nom de la photo,
// identifiant de la personne), deux etudiants ne peuvent pas la partager.
// Sont aussi bloquants les problemes de structure sans lesquels il n'y a rien a
// construire (sheet_etudiant.json absent, dossier de donnees ou promotion absent).
//
// Usage :
//   node scripts/dry-build.mjs                  -> valide fixtures/ (toutes les periodes)
//   node scripts/dry-build.mjs --root <dossier>  -> valide un dossier donne
//   node scripts/dry-build.mjs --demo-invalid    -> rejoue fixtures/invalid/* : le
//                                                    doublon d'ID doit bloquer, les
//                                                    autres cas doivent avertir
// =============================================================================

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");

// Nombre maximal de lignes d'avertissement affichees par promotion.
const MAX_WARNINGS_SHOWN = 40;

class ValidationError extends Error {}

const text = (v) => String(v ?? "");

/**
 * Valide une periode (un dossier [Periode]/).
 *  - leve une ValidationError pour un probleme BLOQUANT (doublon d'ID, ...) ;
 *  - sinon retourne la liste des avertissements [{ type, message }].
 */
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

  // --- BLOQUANT : doublon d'ID dans le sheet etudiant ----------------------
  // Un ID vide n'est pas un doublon : l'etudiant aura simplement le placeholder.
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

  // --- AVERTISSEMENT : etudiant sans photo individuelle -> placeholder -----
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

  // --- AVERTISSEMENT : filiere sans photo_group.png -> placeholder ---------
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

  // --- AVERTISSEMENT : cours (dossier Annee) sans support.pdf -> pas de lien
  const coursesRoot = path.join(periodDir, "cours");
  if (fs.existsSync(coursesRoot)) {
    for (const filiereDir of fs.readdirSync(coursesRoot, { withFileTypes: true })) {
      if (!filiereDir.isDirectory()) continue;
      const filierePath = path.join(coursesRoot, filiereDir.name);

      for (const coursDir of fs.readdirSync(filierePath, { withFileTypes: true })) {
        if (!coursDir.isDirectory()) continue;
        const coursPath = path.join(filierePath, coursDir.name);

        for (const anneeDir of fs.readdirSync(coursPath, { withFileTypes: true })) {
          if (!anneeDir.isDirectory()) continue;
          const pdfPath = path.join(coursPath, anneeDir.name, "support.pdf");

          if (!fs.existsSync(pdfPath)) {
            warn(
              "PDF",
              `PDF manquant pour le cours "${filiereDir.name}/${coursDir.name}/${anneeDir.name}" : ` +
                `aucun lien affiche. Fichier attendu : cours/${filiereDir.name}/${coursDir.name}/${anneeDir.name}/support.pdf`
            );
          }
        }
      }
    }
  }

  return warnings;
}

/** Affiche les avertissements d'une promotion, groupes par type. */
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

/**
 * Valide toutes les periodes trouvees sous `root` (hors dossier "invalid").
 * Retourne le nombre total d'avertissements.
 */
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

// Comportement attendu pour chaque cas de fixtures/invalid/ :
// "bloque" = ValidationError ; sinon le type d'avertissement qui doit apparaitre.
const EXPECTED = {
  "doublon-id": "bloque",
  "photo-manquante": "photo",
  "photo-groupe-manquante": "photo de groupe",
  "pdf-manquant": "PDF",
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
  console.log("Le doublon d'ID bloque ; photos et PDF manquants sont signales sans bloquer.");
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
        ? path.resolve(process.env.ARCHIVE_DATA_ROOT) // meme racine que data.mjs (ex. .drive-data)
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
