#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "..");
const FIXTURES_ROOT = process.env.ARCHIVE_DATA_ROOT
  ? path.resolve(process.env.ARCHIVE_DATA_ROOT)
  : path.join(PROJECT_ROOT, "fixtures");
const PUBLIC_DATA = path.join(PROJECT_ROOT, "public", "data");

function copyRecursive(src, dest, filter) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry), filter);
    }
  } else if (stat.isFile()) {
    if (!filter || filter(src)) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(src, dest);
    }
  }
}

function main() {
  if (fs.existsSync(PUBLIC_DATA)) {
    fs.rmSync(PUBLIC_DATA, { recursive: true, force: true });
  }
  fs.mkdirSync(PUBLIC_DATA, { recursive: true });

  const periods = fs
    .readdirSync(FIXTURES_ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== "invalid")
    .map((d) => d.name);

  const isAsset = (filePath) => {
    const parts = path.relative(FIXTURES_ROOT, filePath).split(path.sep);
    const name = parts[parts.length - 1];
    if (/^placeholder(\..+)?$/i.test(name) || name.startsWith(".")) return false;
    if (parts[1] === "cours") return !/^metadata\.json$/i.test(name);
    return /\.(jpe?g|png)$/i.test(name);
  };

  for (const period of periods) {
    const src = path.join(FIXTURES_ROOT, period);
    const dest = path.join(PUBLIC_DATA, period);
    copyRecursive(src, dest, isAsset);
  }

  fs.copyFileSync(path.join(PROJECT_ROOT, "assets", "placeholder.png"), path.join(PUBLIC_DATA, "placeholder.png"));

  console.log(`Assets copies vers ${path.relative(PROJECT_ROOT, PUBLIC_DATA)}/ pour ${periods.length} periode(s).`);
}

main();
