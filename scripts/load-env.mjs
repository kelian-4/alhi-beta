import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ENV_FILE = path.resolve(HERE, "..", ".env");

export function parseEnv(text) {
  const out = {};
  const lines = String(text).replace(/^\uFEFF/, "").split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith("#")) continue;
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let value = m[2].trim();
    const quote = value[0];
    if ((quote === '"' || quote === "'") && value.length > 1) {
      let end = value.indexOf(quote, 1);
      let j = i;
      while (end === -1 && j + 1 < lines.length) {
        j++;
        value += "\n" + lines[j];
        end = value.indexOf(quote, 1);
      }
      if (end === -1) {
        value = value.slice(1);
      } else {
        value = value.slice(1, end);
        i = j;
      }
    } else if (value.startsWith("{")) {
      let acc = value;
      let j = i;
      let complete = false;
      for (;;) {
        try {
          JSON.parse(acc);
          complete = true;
          break;
        } catch {}
        if (j + 1 >= lines.length) break;
        j++;
        acc += "\n" + lines[j];
      }
      if (complete) {
        value = acc;
        i = j;
      }
    } else {
      value = value.replace(/\s+#.*$/, "");
    }
    out[m[1]] = value;
  }
  return out;
}

export function loadEnv(file = DEFAULT_ENV_FILE, env = process.env) {
  if (!fs.existsSync(file)) return [];
  const added = [];
  for (const [key, value] of Object.entries(parseEnv(fs.readFileSync(file, "utf8")))) {
    if (env[key] === undefined) {
      env[key] = value;
      added.push(key);
    }
  }
  return added;
}
