#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.env.ARCHIVE_DATA_ROOT ??= path.join(PROJECT, "fixtures");
const { loadPeriods } = await import("../src/lib/data.mjs");

let checks = 0;
const ok = (message) => {
  checks++;
  console.log(`  OK  ${message}`);
};

const periods = loadPeriods();
assert.ok(periods.length >= 2, "les jeux de test doivent contenir au moins deux promotions");
const dist = path.join(PROJECT, "dist");
assert.ok(fs.existsSync(path.join(dist, "index.html")), "dist/ est absent : lance d'abord npm run build");
const BASE = "/alhi-beta";
const page = (...parts) => fs.readFileSync(path.join(dist, ...parts, "index.html"), "utf8");

const scriptFiles = (html) => {
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file) || !fs.existsSync(file)) return;
    seen.add(file);
    const code = fs.readFileSync(file, "utf8");
    for (const m of code.matchAll(/(?:from|import)\s*["'](\.\/[^"']+\.js)["']/g)) visit(path.join(path.dirname(file), m[1]));
  };
  const toFile = (src) => path.join(dist, src.replace(BASE, ""));
  for (const m of html.matchAll(/src="([^"]+\.js)"/g)) visit(toFile(m[1]));
  for (const m of html.matchAll(/import\s*["']([^"']+\.js)["']/g)) visit(toFile(m[1]));
  return [...seen];
};
const codeOf = (files) => files.map((f) => fs.readFileSync(f, "utf8")).join("\n");

{
  const login = page();
  const scripts = [...login.matchAll(/<script[^>]*>(.*?)<\/script>/gs)].map((m) => m[1]).join("\n");
  assert.ok(scripts.includes("/home") && !scripts.includes("/museum"), "la connexion mène à l'accueil");
  ok("connexion : mène à l'accueil");
}

{
  const nav = (html) => ["Book", "Visite 3D", "Cours"].every((label) => html.includes(`>${label}</a>`)) && !html.includes("Les archives");
  for (const [name, html] of [["home", page("home")], ["book", page("book")], ["cours", page("cours")]]) {
    assert.ok(nav(html), `${name} : navigation Book, Visite 3D, Cours`);
    assert.ok(html.includes(`href="${BASE}/museum"`), `${name} : lien vers la visite 3D`);
  }
  assert.ok(page("home").includes("Visite virtuelle 3D"));
  ok("navigation : Book, Visite 3D et Cours partout ; l'accueil propose la visite virtuelle");
}

{
  const book = page("book");
  for (const id of periods) {
    assert.ok(new RegExp(`<button[^>]*data-period="${id}"[^>]*aria-label="Ouvrir le livre de la promotion ${id}"`).test(book), `liste des promotions : un bouton pour ${id}`);
    assert.ok(new RegExp(`class="book-source"[^>]*data-period="${id}"|data-period="${id}"[^>]*class="book-source"`).test(book), `livre de ${id}`);
  }
  const js = codeOf(scriptFiles(book));
  assert.ok(/URLSearchParams/.test(js) && /promo/.test(js), "lien direct ?promo=<période> pour prendre un livre");
  assert.ok(/import\(["']\.\/library3d\.[^"']+\.js["']\)/.test(js), "la bibliothèque 3D est un fichier chargé après coup");
  const lazy = [...js.matchAll(/import\(["'](\.\/library3d\.[^"']+\.js)["']\)/g)].map((m) => m[1]);
  const chunkCode = fs.readFileSync(path.join(dist, "_astro", lazy[0].replace("./", "")), "utf8");
  assert.ok(/import\s*["']\.\/[^"']+\.js["']|from\s*["']\.\/[^"']+\.js["']/.test(chunkCode), "le chunk 3D est bien un module séparé");
  assert.ok(!/lib-room|book-spine|lib-desk|lib-case/.test(book), "plus aucun reste de l'étagère CSS dans la page");
  assert.ok(/class="nav nav--wood"/.test(book), "la barre de navigation du Book a le thème bois");
  assert.ok(!/class="nav nav--wood"/.test(page("home")) && !/class="nav nav--wood"/.test(page("cours")), "le thème bois reste propre à la page Book");
  ok("Book : un bouton et un livre par promotion, plus d'étagère CSS, barre de navigation bois uniquement sur cette page, lien direct ?promo=");
}

{
  const museum = page("museum");
  assert.ok(new RegExp(`href="${BASE}/book"[^>]*>← Quitter la visite`).test(museum), "bouton Quitter la visite");
  const js = codeOf(scriptFiles(museum));
  assert.ok(!/\?promo=/.test(js), "le musée ne contient plus de livre 3D");
  assert.ok(/WebGLRenderer/.test(js), "le musée embarque la 3D");
  ok("musée : bouton Quitter la visite vers l'étagère, plus de livre 3D");
}

{
  for (const [name, html] of [["home", page("home")], ["book", page("book")], ["cours", page("cours")], ...periods.map((id) => [`promo/${id}`, page("promo", id)])]) {
    const js = codeOf(scriptFiles(html));
    assert.ok(!/WebGLRenderer|three\.module/.test(js), `${name} embarque Three.js`);
  }
  ok("légèreté : aucune page hors musée n'embarque la 3D");
}

console.log(`\nTous les tests passent (${checks} groupes de vérifications).`);
