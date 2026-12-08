#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { demandeFromEnv, outputLines, parseDemande } from "./lib/demande.mjs";

const ROOT = path.resolve(process.env.RACINE ?? path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));

try {
  const demande = process.env.EVENEMENT === "workflow_dispatch" ? demandeFromEnv(process.env) : parseDemande(JSON.parse(fs.readFileSync(path.join(ROOT, "assets", "demande.json"), "utf8")));
  console.log(outputLines(demande).join("\n"));
} catch (error) {
  console.error(`Demande invalide : ${error.message}`);
  process.exit(2);
}
