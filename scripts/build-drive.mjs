#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import path from "node:path";
import { loadEnv } from "./load-env.mjs";

loadEnv();

const dataDir = path.resolve(process.env.DRIVE_DATA_DIR || ".drive-data");

function run(cmd, args, env = {}) {
  const r = spawnSync(cmd, args, {
    stdio: "inherit",
    env: { ...process.env, ...env },
    shell: process.platform === "win32",
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

run(process.execPath, ["scripts/sync-drive.mjs"]);
run("npm", ["run", "build"], { ARCHIVE_DATA_ROOT: dataDir });
