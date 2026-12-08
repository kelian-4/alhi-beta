import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ALLOWED_DESTINATIONS,
  ALLOWED_HOSTS,
  assertHttps,
  assertZipEntries,
  budgetState,
  checkModel,
  findZipLinks,
  glbInfo,
  licenseText,
  mergeLock,
  pageSaysCc0,
  pickModelFiles,
  pickTextureFiles,
  rankPolyHaven,
  reportLine,
  safeJoin,
  sha256,
  validateManifest,
} from "./lib/assets.mjs";

const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ok = (name) => console.log(`  OK  ${name}`);
const manifest = JSON.parse(fs.readFileSync(path.join(PROJECT, "assets", "manifest.json"), "utf8"));

{
  assert.deepEqual(validateManifest(manifest), [], "le manifeste du depot est valide");
  const bad = (change) => validateManifest(change(structuredClone(manifest)));
  assert.ok(bad((m) => ((m.version = 2), m)).some((p) => p.includes("version")));
  assert.ok(bad((m) => (delete m.budgets.totalMb, m)).some((p) => p.includes("totalMb")));
  assert.ok(bad((m) => (m.groups.textures.push({ ...m.groups.textures[0] }), m)).some((p) => p.includes("double")));
  assert.ok(bad((m) => ((m.groups.textures[0].destination = "src"), m)).some((p) => p.includes("destination")));
  assert.ok(bad((m) => ((m.groups.textures[0].destination = "public/textures/../../src"), m)).some((p) => p.includes("destination")));
  assert.ok(bad((m) => ((m.groups.textures[0].license = "MIT"), m)).some((p) => p.includes("licence")));
  assert.ok(bad((m) => ((m.groups.textures[0].license = "CC-BY-4.0"), m)).some((p) => p.includes("CC0")), "Poly Haven doit rester CC0");
  assert.ok(bad((m) => ((m.groups.textures[0].source = "magie"), m)).some((p) => p.includes("source")));
  assert.ok(bad((m) => ((m.groups.textures[0].id = "../evil"), m)).some((p) => p.includes("identifiant")));
  assert.ok(bad((m) => ((m.groups.textures[0].search = []), m)).some((p) => p.includes("recherche")));
  assert.ok(bad((m) => ((m.groups.personnes[0].page = "http://kenney.nl/x"), m)).some((p) => p.includes("securisee")));
  assert.ok(bad((m) => ((m.groups.personnes[0].page = "https://evil.example/x"), m)).some((p) => p.includes("autorise")));
  assert.ok(bad((m) => (delete m.groups.modeles, m)).some((p) => p.includes("modeles")));
  for (const group of Object.values(manifest.groups)) for (const entry of group) assert.ok(ALLOWED_DESTINATIONS.includes(entry.destination));
  const total = Object.values(manifest.groups).flat().length;
  assert.ok(total >= 12, `${total} entrees`);
  ok("manifeste : valide, et refuse version, budget, doublon, destination hors liste, licence interdite, source inconnue, identifiant piege, page non securisee ou d'un autre site");
}

{
  assert.equal(assertHttps("https://api.polyhaven.com/assets").hostname, "api.polyhaven.com");
  assert.equal(assertHttps("https://dl.polyhaven.org/file/x.jpg").hostname, "dl.polyhaven.org");
  for (const url of ["http://api.polyhaven.com/x", "https://evil.example/x", "https://api.polyhaven.com.evil.example/x", "https://user:pass@api.polyhaven.com/x", "ftp://api.polyhaven.com/x", "javascript:alert(1)", "pas une adresse", "", "https://polyhaven.com@evil.example/"]) {
    assert.throws(() => assertHttps(url), undefined, url);
  }
  assert.throws(() => assertHttps("https://notpolyhaven.com/x"), undefined, "un nom qui finit pareil sans etre un sous-domaine");
  assert.ok(ALLOWED_HOSTS.every((host) => !host.includes("*") && host.includes(".")));
  ok("adresses : https seulement, liste de sites autorisee, sous-domaines acceptes, faux sous-domaines, identifiants dans l'adresse et autres protocoles refuses");
}

{
  const root = path.join(os.tmpdir(), "ali-racine");
  assert.equal(safeJoin(root, "public", "a.glb"), path.join(root, "public", "a.glb"));
  assert.equal(safeJoin(root, "dossier/sous/fichier.webp"), path.join(root, "dossier", "sous", "fichier.webp"));
  for (const parts of [["../x"], ["a", "../../x"], ["/etc/passwd"], ["C:\\Windows"], ["a\\..\\..\\x"], ["a\0b"], [""], ["..\\x"], [".."]]) assert.throws(() => safeJoin(root, ...parts), undefined, JSON.stringify(parts));
  assert.deepEqual(assertZipEntries(["a.glb", "textures/b.png"], root), ["a.glb", "textures/b.png"]);
  for (const names of [[], ["../evil.glb"], ["ok.glb", "/abs.glb"], ["dossier/../../evil"], Array.from({ length: 401 }, (_, i) => `f${i}`)]) assert.throws(() => assertZipEntries(names, root));
  ok("chemins : aucun fichier ne peut sortir du dossier cible (../, chemin absolu, antislash, caractere nul) ; archive piegee, vide ou immense refusee");
}

{
  const list = {
    tree_small_02: { name: "Small Tree", tags: ["tree", "plant"], categories: ["nature"], download_count: 500, authors: { "Jane Doe": "All" } },
    tree_dead_01: { name: "Dead Tree", tags: ["tree", "dead"], categories: ["nature"], download_count: 900, authors: { Someone: "All" } },
    tree_big_01: { name: "Big Tree", tags: ["tree"], categories: ["nature"], download_count: 800, authors: {} },
    bench_01: { name: "Bench", tags: ["bench"], categories: ["furniture"], download_count: 100 },
    tree_alpha: { name: "Alpha Tree", tags: ["tree"], categories: ["nature"], download_count: 800 },
  };
  assert.deepEqual(rankPolyHaven(list, { search: ["tree"], limit: 10 }).map((r) => r.id), ["tree_dead_01", "tree_alpha", "tree_big_01", "tree_small_02"], "tri par popularite puis par nom");
  assert.deepEqual(rankPolyHaven(list, { search: ["tree"], exclude: ["dead"], limit: 2 }).map((r) => r.id), ["tree_alpha", "tree_big_01"], "exclusions et limite");
  assert.deepEqual(rankPolyHaven(list, { search: ["TREE", "plant"] }).map((r) => r.id), ["tree_small_02"], "tous les termes, sans tenir compte des majuscules");
  assert.deepEqual(rankPolyHaven(list, { search: ["spaceship"] }), []);
  assert.deepEqual(rankPolyHaven(null, { search: ["tree"] }), []);
  assert.deepEqual(rankPolyHaven(list, { search: ["tree"], limit: 1 })[0].authors, ["Someone"]);
  assert.deepEqual(rankPolyHaven(list, { search: ["bench"] })[0].authors, [], "auteur inconnu : liste vide");

  const modelFiles = { gltf: { "1k": { gltf: { url: "https://dl.polyhaven.org/m.gltf", size: 10, include: { "m.bin": { url: "https://dl.polyhaven.org/m.bin", size: 5 }, "textures/d.jpg": { url: "https://dl.polyhaven.org/d.jpg" } } } } } };
  const picked = pickModelFiles(modelFiles, "1k");
  assert.equal(picked.url, "https://dl.polyhaven.org/m.gltf");
  assert.deepEqual(picked.includes.map((i) => i.relative), ["m.bin", "textures/d.jpg"]);
  assert.equal(pickModelFiles(modelFiles, "4k"), null);
  assert.equal(pickModelFiles({}, "1k"), null);
  const textureFiles = { Diffuse: { "1k": { jpg: { url: "https://x/c.jpg", size: 1 }, png: { url: "https://x/c.png" } } }, nor_gl: { "1k": { png: { url: "https://x/n.png" } } }, Rough: { "2k": {} } };
  const textures = pickTextureFiles(textureFiles, "1k");
  assert.equal(textures.color.url, "https://x/c.jpg", "jpg avant png");
  assert.equal(textures.normal.url, "https://x/n.png");
  assert.equal(textures.roughness, null);
  assert.equal(pickTextureFiles({ nor_gl: textureFiles.nor_gl }, "1k"), null, "sans couleur, pas de texture");
  ok("Poly Haven : classement par popularite, exclusions, termes combines, auteurs, choix des fichiers de modele et de texture, cas absents");
}

{
  const html = '<a href="/media/pages/assets/x/abc/kenney_characters.zip">Download</a> <a href=\'https://kenney.nl/media/other.ZIP\'>x</a> <a href="/page.html">p</a> <a href="/media/pages/assets/x/abc/kenney_characters.zip">again</a>';
  assert.deepEqual(findZipLinks(html, "https://kenney.nl/assets/animated-characters-1"), ["https://kenney.nl/media/pages/assets/x/abc/kenney_characters.zip", "https://kenney.nl/media/other.ZIP"]);
  assert.deepEqual(findZipLinks("<p>rien</p>", "https://kenney.nl/"), []);
  assert.ok(pageSaysCc0("License: Creative Commons CC0") && pageSaysCc0("cc0") && pageSaysCc0("Creative Commons Zero"));
  assert.ok(!pageSaysCc0("License: Creative Commons BY 4.0 all rights reserved"));
  ok("Kenney : liens de telechargement extraits sans doublon, licence CC0 exigee sur la page");
}

{
  const models = fs.readdirSync(path.join(PROJECT, "public", "models")).filter((f) => f.endsWith(".glb"));
  assert.ok(models.length >= 20);
  const real = fs.readFileSync(path.join(PROJECT, "public", "models", models[0]));
  const info = glbInfo(real);
  assert.ok(info.meshes >= 1 && info.bytes === real.length && info.skins === 0 && info.animations === 0 && Array.isArray(info.extensionsRequired));
  assert.deepEqual(checkModel(info, { maxKb: 1000 }), []);
  assert.ok(checkModel(info, { maxKb: 1 }).some((p) => p.includes("trop lourd")));
  assert.ok(checkModel(info, { maxKb: 1000, needSkin: true }).some((p) => p.includes("squelette")));
  assert.ok(checkModel(info, { maxKb: 1000, needAnimation: true }).some((p) => p.includes("animation")));
  assert.ok(checkModel({ ...info, meshes: 0 }, { maxKb: 1000 }).includes("aucun maillage"));
  assert.ok(checkModel({ ...info, extensionsRequired: ["KHR_draco_mesh_compression"] }, { maxKb: 1000 }).some((p) => p.includes("extensions")));
  assert.deepEqual(checkModel({ ...info, extensionsRequired: ["KHR_texture_transform"] }, { maxKb: 1000 }), []);
  const mutate = (fn) => {
    const copy = Buffer.from(real);
    fn(copy);
    return copy;
  };
  assert.throws(() => glbInfo(Buffer.alloc(5)));
  assert.throws(() => glbInfo(Buffer.from("PK\u0003\u0004".padEnd(64, "0"))), /pas un fichier GLB/);
  assert.throws(() => glbInfo(mutate((b) => b.writeUInt32LE(1, 4))), /version/);
  assert.throws(() => glbInfo(mutate((b) => b.writeUInt32LE(b.length + 100, 8))), /tronque/);
  assert.throws(() => glbInfo(mutate((b) => b.write("XXXX", 16, "ascii"))), /JSON/);
  assert.throws(() => glbInfo(mutate((b) => b.writeUInt32LE(b.length, 12))), /JSON/);
  assert.throws(() => glbInfo(mutate((b) => b.write("{{{{", 20, "ascii"))), /illisible/);
  assert.throws(() => glbInfo("pas un buffer"));
  ok("GLB : lecture d'un vrai modele du depot, poids, squelette et animation exiges au besoin, extensions risquees refusees, fichiers tronques, falsifies ou illisibles rejetes");
}

{
  const text = licenseText([
    { title: "Arbre (tree_01)", authors: ["Jane Doe"], source: "https://polyhaven.com/a/tree_01", license: "CC0-1.0", changes: "converti en GLB" },
    { title: "Perso", authors: [], source: "https://example.org/p", license: "CC-BY-4.0", changes: "optimise" },
  ]);
  assert.ok(text.includes("Jane Doe") && text.includes("https://polyhaven.com/a/tree_01") && text.includes("CC0-1.0") && text.includes("converti en GLB"));
  assert.ok(text.includes("voir la page source"), "auteur inconnu signale");
  assert.equal((text.match(/Attribution obligatoire/g) ?? []).length, 1, "l'attribution n'est exigee que pour CC BY");
  assert.ok(!text.includes("undefined"));
  assert.deepEqual(mergeLock({ a: 1 }, "b", { x: 2 }), { a: 1, b: { x: 2 } });
  const frozen = Object.freeze({ a: 1 });
  assert.doesNotThrow(() => mergeLock(frozen, "b", {}));
  assert.deepEqual(budgetState(10 * 1024 * 1024, 40), { used: 10, over: false });
  assert.equal(budgetState(41 * 1024 * 1024, 40).over, true);
  assert.equal(budgetState(40 * 1024 * 1024, 40).over, false);
  assert.equal(sha256(Buffer.from("abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.equal(reportLine({ status: "ok", group: "textures", id: "x", detail: "d" }), "OK | textures/x | d");
  assert.ok(reportLine({ status: "echec", group: "g", id: "i", detail: "d" }).startsWith("ECHEC"));
  assert.ok(reportLine({ status: "ignore", group: "g", id: "i", detail: "d" }).startsWith("IGNORE"));
  ok("credits et suivi : LICENSE.txt avec auteur, source, licence et modifications (attribution seulement pour CC BY), verrou sans modification de l'existant, budget, empreinte, rapport");
}

{
  const run = (env, manifestOverride) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "ali-fetch-"));
    fs.mkdirSync(path.join(root, "assets"));
    const m = manifestOverride ?? { ...manifest, groups: { textures: [], modeles: [], personnes: manifest.groups.personnes.filter((e) => e.source === "url") } };
    fs.writeFileSync(path.join(root, "assets", "manifest.json"), JSON.stringify(m));
    const result = spawnSync(process.execPath, [path.join(PROJECT, "scripts", "fetch-assets.mjs")], { env: { PATH: process.env.PATH, RACINE: root, GROUPE: "tous", ...env }, encoding: "utf8", timeout: 60000 });
    const files = [];
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : files.push(path.relative(root, path.join(dir, e.name)))));
    walk(root);
    const report = fs.existsSync(path.join(root, "assets", "rapport-telechargement.md")) ? fs.readFileSync(path.join(root, "assets", "rapport-telechargement.md"), "utf8") : "";
    fs.rmSync(root, { recursive: true, force: true });
    return { status: result.status, out: result.stdout + result.stderr, files: files.sort(), report };
  };
  const none = run({});
  assert.equal(none.status, 0, none.out);
  assert.deepEqual(none.files, ["assets/assets.lock.json", "assets/manifest.json", "assets/rapport-telechargement.md"], "sans adresse : rapport et verrou seulement");
  assert.ok(none.report.includes("IGNORE | personnes/personnage-fourni | aucune adresse fournie"));
  assert.ok(none.out.includes("::warning title=Ressources 1::IGNORE"), "annotation visible dans l'interface GitHub");
  const cases = [
    [{ URL_PERSONNAGE: "https://exemple.org/p.glb", LICENCE_PERSONNAGE: "MIT", AUTEUR_PERSONNAGE: "A", SOURCE_PERSONNAGE: "https://exemple.org/p" }, "licence non autorisee"],
    [{ URL_PERSONNAGE: "https://exemple.org/p.glb", LICENCE_PERSONNAGE: "CC0-1.0", AUTEUR_PERSONNAGE: "", SOURCE_PERSONNAGE: "https://exemple.org/p" }, "auteur obligatoire"],
    [{ URL_PERSONNAGE: "http://exemple.org/p.glb", LICENCE_PERSONNAGE: "CC0-1.0", AUTEUR_PERSONNAGE: "A", SOURCE_PERSONNAGE: "https://exemple.org/p" }, "non securisee"],
    [{ URL_PERSONNAGE: "https://localhost/p.glb", LICENCE_PERSONNAGE: "CC0-1.0", AUTEUR_PERSONNAGE: "A", SOURCE_PERSONNAGE: "https://exemple.org/p" }, "adresse privee"],
    [{ URL_PERSONNAGE: "https://192.168.1.10/p.glb", LICENCE_PERSONNAGE: "CC0-1.0", AUTEUR_PERSONNAGE: "A", SOURCE_PERSONNAGE: "https://exemple.org/p" }, "adresse privee"],
    [{ URL_PERSONNAGE: "https://exemple.org/p.glb", LICENCE_PERSONNAGE: "CC0-1.0", AUTEUR_PERSONNAGE: "A", SOURCE_PERSONNAGE: "pas une page" }, "adresse invalide"],
  ];
  for (const [env, expected] of cases) {
    const result = run(env);
    assert.equal(result.status, 1, `${expected} : code ${result.status}\n${result.out}`);
    assert.ok(result.report.includes("ECHEC") && result.report.includes(expected), `${expected} : ${result.report}`);
    assert.ok(!result.files.some((f) => f.startsWith("public")), "un echec n'ecrit aucune ressource");
  }
  const invalid = run({}, { ...manifest, version: 9 });
  assert.equal(invalid.status, 2);
  assert.ok(invalid.out.includes("Manifeste invalide"));
  const unknownGroup = run({ GROUPE: "nimportequoi" });
  assert.equal(unknownGroup.status, 2);
  ok("script : sans adresse il ne fait rien d'autre qu'un rapport ; licence interdite, auteur absent, adresse non securisee, privee ou invalide : echec net, rien d'ecrit ; manifeste invalide et groupe inconnu : code 2");
}

{
  const yaml = fs.readFileSync(path.join(PROJECT, ".github", "workflows", "ressources-libres.yml"), "utf8");
  const runs = [...yaml.matchAll(/run: \|?\n?([\s\S]*?)(?=\n\s{6}- |\n\s{8}\w+:|$)/g)].map((m) => m[1]);
  assert.ok(!/\$\{\{\s*inputs\./.test(runs.join("\n")), "aucune entree utilisateur injectee dans un script shell");
  assert.ok(!/\$\{\{\s*github\.(event|head_ref)/.test(runs.join("\n")));
  for (const line of yaml.split("\n").filter((l) => /uses:/.test(l))) assert.match(line, /@[0-9a-f]{40}$/, `action non epinglee : ${line.trim()}`);
  assert.match(yaml, /permissions:\n\s+contents: write/);
  assert.ok(!/pull_request|push:|schedule:/.test(yaml), "declenchement manuel uniquement");
  assert.match(yaml, /workflow_dispatch:/);
  assert.match(yaml, /timeout-minutes: \d+/);
  assert.match(yaml, /concurrency:/);
  assert.ok(!/(^|\s)#/.test(yaml.replace(/\$\{\{[^}]*\}\}/g, "")), "aucun commentaire dans le workflow");
  assert.ok(/@gltf-transform\/core@\d+\.\d+\.\d+ /.test(yaml) && !/@latest|@\^|@~/.test(yaml), "versions des outils epinglees exactement");
  assert.ok(/--ignore-scripts/.test(yaml.split("\n").find((l) => l.includes("gltf-transform"))), "installation sans scripts d'installation");
  for (const key of ["URL_PERSONNAGE", "LICENCE_PERSONNAGE", "AUTEUR_PERSONNAGE", "SOURCE_PERSONNAGE", "GROUPE"]) assert.match(yaml, new RegExp(`${key}: \\$\\{\\{ inputs\\.`), `${key} passe par l'environnement`);
  assert.match(yaml, /if: \$\{\{ always\(\) && inputs\.ecrire \}\}/, "l'enregistrement se fait meme si une ressource echoue, sauf essai a blanc");
  assert.ok(/git pull --rebase/.test(yaml) && /git push/.test(yaml));
  assert.ok(!/--force|-f /.test(yaml.replace("rm -f", "")), "aucun push force");
  const added = [...yaml.matchAll(/git add --all -- "\$chemin"/g)].length;
  assert.equal(added, 1);
  const list = yaml.match(/for chemin in ([^;]+); do/)[1].split(" ");
  assert.ok(list.every((p) => p.startsWith("public/") || p.startsWith("assets/")), "seuls public/ et assets/ sont enregistres");
  ok("workflow : declenchement manuel, entrees utilisateur passees par l'environnement (pas d'injection), actions epinglees par empreinte, outils epingles et sans scripts, droits d'ecriture limites, push sans force, seuls public/ et assets/ enregistres, aucun commentaire");
}

console.log("\nTous les tests passent (9 groupes de verifications).");
