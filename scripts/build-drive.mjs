#!/usr/bin/env node
// =============================================================================
// Synchronise l'archive depuis Google Drive, puis construit le site avec ces
// donnees. Equivalent de `npm run sync-drive` suivi de `npm run build` avec
// ARCHIVE_DATA_ROOT pointe sur le dossier synchronise (fonctionne aussi sous
// Windows, sans syntaxe de variable d'environnement propre a un systeme).
//
// `npm run build` execute avant l'etape `prebuild` : le dry-build valide donc
// les donnees telechargees, et bloque le build si elles sont invalides.
// =============================================================================

import { spawnSync } from "node:child_process";
import path from "node:path";
import { loadEnv } from "./load-env.mjs";

loadEnv();

const dataDir = path.resolve(process.env.DRIVE_DATA_DIR || ".drive-data");

function run(cmd, args, env = {}) {
  const r = spawnSync(cmd, args, {
    stdio: "inherit",
    env: { ...process.env, ...env },
    shell: process.platform === "win32", // npm est un .cmd sous Windows
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

run(process.execPath, ["scripts/sync-drive.mjs"]);
run("npm", ["run", "build"], { ARCHIVE_DATA_ROOT: dataDir });
