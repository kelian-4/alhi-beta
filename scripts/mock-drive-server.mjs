#!/usr/bin/env node
// =============================================================================
// Faux serveur Google Drive + faux point d'authentification, pour tester le
// connecteur (scripts/sync-drive.mjs) sans reseau ni compte Google.
// Sert le contenu de scripts/test-data/mock-drive/ comme s'il s'agissait d'un
// Drive reel : l'arborescence envoyee sur le Drive de test.
//
// Utilise par `npm run test:drive`. Peut aussi tourner seul pour essayer toute
// la chaine hors ligne :
//   node scripts/mock-drive-server.mjs --port 8765 --sa /tmp/cle.json
// puis, dans un autre terminal :
//   GOOGLE_SERVICE_ACCOUNT_FILE=/tmp/cle.json DRIVE_ROOT_FOLDER_ID=ROOT \
//   DRIVE_API_BASE=http://127.0.0.1:8765/drive/v3 npm run check-drive
// =============================================================================

import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const MOCK_ROOT = path.join(HERE, "test-data", "mock-drive");
export const TOKEN = "jeton-de-test";
const FOLDER = "application/vnd.google-apps.folder";
const GSHEET = "application/vnd.google-apps.spreadsheet";

const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
export const privatePem = privateKey.export({ type: "pkcs8", format: "pem" });

export function startMock({ pageSize = 1000, failFirstList = false, gsheets = new Set(), port = 0 } = {}) {
  const calls = { token: 0, list: 0, media: 0, export: 0, fail: 0 };
  const idOf = (rel) => (rel === "" ? "ROOT" : Buffer.from(rel).toString("base64url"));
  const relOf = (id) => (id === "ROOT" ? "" : Buffer.from(id, "base64url").toString());
  const mime = (n) =>
    /\.pdf$/i.test(n) ? "application/pdf" : /\.jpe?g$/i.test(n) ? "image/jpeg" : /\.png$/i.test(n) ? "image/png"
    : /\.json$/i.test(n) ? "application/json" : /\.xlsx$/i.test(n) ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "text/plain";
  const full = (rel) => {
    const p = path.resolve(MOCK_ROOT, rel);
    return p.startsWith(MOCK_ROOT) ? p : null; // jamais en dehors du faux Drive
  };

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const json = (code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };

    // --- point d'authentification : verifie la signature RS256 du JWT ---
    if (url.pathname === "/token" && req.method === "POST") {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        calls.token++;
        const form = new URLSearchParams(body);
        const [h, c, s] = (form.get("assertion") || "").split(".");
        const claim = c ? JSON.parse(Buffer.from(c, "base64url").toString()) : {};
        const signed = h && c && s && crypto.verify("RSA-SHA256", Buffer.from(`${h}.${c}`), publicKey, Buffer.from(s, "base64url"));
        const valid =
          form.get("grant_type") === "urn:ietf:params:oauth:grant-type:jwt-bearer" && signed &&
          claim.iss === "test@projet.iam.gserviceaccount.com" &&
          claim.scope === "https://www.googleapis.com/auth/drive.readonly" &&
          claim.aud === `http://127.0.0.1:${server.address().port}/token` && claim.exp > claim.iat;
        valid ? json(200, { access_token: TOKEN, expires_in: 3600 }) : json(400, { error: "invalid_grant" });
      });
      return;
    }

    if (req.headers.authorization !== `Bearer ${TOKEN}`) return json(401, { error: { code: 401 } });

    // --- listage d'un dossier (pagine) ---
    if (url.pathname === "/drive/v3/files") {
      if (failFirstList && calls.fail === 0) { calls.fail++; res.writeHead(503); res.end("busy"); return; }
      calls.list++;
      const parent = (url.searchParams.get("q") || "").match(/^'([^']+)' in parents and trashed=false$/)?.[1];
      const rel = parent === undefined ? null : relOf(parent);
      const dir = rel === null ? null : full(rel);
      if (!dir || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return json(404, { error: { code: 404, message: "File not found" } });
      const names = fs.readdirSync(dir).sort();
      const offset = Number(url.searchParams.get("pageToken") || 0);
      const slice = names.slice(offset, offset + pageSize);
      const files = slice.map((name) => {
        const r = path.posix.join(rel, name);
        const st = fs.statSync(full(r));
        if (st.isDirectory()) return { id: idOf(r), name, mimeType: FOLDER };
        const base = name.replace(/\.xlsx$/i, "");
        if (gsheets.has(base)) return { id: idOf(r), name: base, mimeType: GSHEET }; // Google Sheet natif
        return { id: idOf(r), name, mimeType: mime(name), size: String(st.size) };
      });
      return json(200, { files, ...(offset + pageSize < names.length ? { nextPageToken: String(offset + pageSize) } : {}) });
    }

    // --- telechargement / export d'un fichier ---
    const m = url.pathname.match(/^\/drive\/v3\/files\/([^/]+)(\/export)?$/);
    if (m) {
      const p = full(relOf(m[1]));
      if (!p || !fs.existsSync(p) || !fs.statSync(p).isFile()) return json(404, { error: { code: 404 } });
      m[2] ? calls.export++ : calls.media++;
      res.writeHead(200, { "Content-Type": "application/octet-stream" });
      return res.end(fs.readFileSync(p));
    }
    json(404, { error: { code: 404 } });
  });

  return new Promise((resolve) =>
    server.listen(port, "127.0.0.1", () => {
      const actual = server.address().port;
      resolve({
        calls,
        apiBase: `http://127.0.0.1:${actual}/drive/v3`,
        tokenUri: `http://127.0.0.1:${actual}/token`,
        close: () => server.close(),
      });
    })
  );
}


// --- utilisation seule : ecrit une cle de compte de service factice et ecoute ---
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
  const port = Number(arg("--port", "8765"));
  const saFile = arg("--sa", "mock-service-account.json");
  const mock = await startMock({ port });
  fs.writeFileSync(
    saFile,
    JSON.stringify({ type: "service_account", client_email: "test@projet.iam.gserviceaccount.com", private_key: privatePem, token_uri: mock.tokenUri })
  );
  console.log(`Faux Drive pret : ${mock.apiBase}  (cle factice ecrite dans ${saFile}, dossier racine : ROOT)`);
}
