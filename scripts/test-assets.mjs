import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { demandeFromEnv, outputLines, parseDemande } from "./lib/demande.mjs";
import {
  ALLOWED_DESTINATIONS,
  DEFAULT_GROUPS,
  ALLOWED_HOSTS,
  assertHttps,
  assertZipEntries,
  matchesTerm,
  budgetState,
  checkModel,
  glbInfo,
  licenseText,
  mergeLock,
  describeCandidates,
  pickCandidates,
  pickModelFiles,
  rawUrl,
  pickTextureFiles,
  rankPolyHaven,
  reportLine,
  safeJoin,
  sha256,
  textureMeta,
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
  assert.ok(bad((m) => ((m.groups.textures[0].ids = ["../etc/passwd"]), m)).some((p) => p.includes("identifiants")));
  assert.ok(bad((m) => ((m.groups.textures[0].ids = "marble_01"), m)).some((p) => p.includes("identifiants")));
  assert.deepEqual(bad((m) => ((m.groups.textures[0].ids = ["marble_01", "beige_wall_001"]), m)), [], "une liste d'identifiants valide est acceptee");
  const gh = (change) => bad((m) => (change(m.groups.personnes.find((e) => e.source === "github")), m));
  assert.ok(gh((e) => (e.ref = "main")).some((p) => p.includes("empreinte")), "une branche mouvante est refusee");
  assert.ok(gh((e) => (e.ref = "6B06065B84E0C363E6240922830FC1F3D36131C2")).some((p) => p.includes("empreinte")));
  assert.ok(gh((e) => (e.repo = "pas-un-depot")).some((p) => p.includes("depot")));
  assert.ok(gh((e) => (e.repo = "../evil")).some((p) => p.includes("depot")));
  assert.ok(gh((e) => (e.files = [])).some((p) => p.includes("GLB")));
  assert.ok(gh((e) => (e.files = ["../../etc/passwd.glb"])).some((p) => p.includes("GLB")));
  assert.ok(gh((e) => (e.files = ["modelos/x.exe"])).some((p) => p.includes("GLB")));
  assert.ok(gh((e) => (e.files = Array.from({ length: 13 }, (_, i) => `m/${i}.glb`))).some((p) => p.includes("GLB")));
  assert.ok(gh((e) => (e.licenseFile = "../LICENSE")).some((p) => p.includes("licence")));
  assert.ok(gh((e) => (e.licenseMarker = "")).some((p) => p.includes("licence")), "le texte de licence a verifier est obligatoire");
  assert.ok(gh((e) => (e.author = "")).some((p) => p.includes("auteur")));
  assert.ok(gh((e) => (e.page = "https://evil.example/x")).some((p) => p.includes("autorise")));
  assert.ok(gh((e) => (e.page = "http://github.com/x")).some((p) => p.includes("securisee")));
  assert.ok(gh((e) => (e.license = "MIT")).some((p) => p.includes("licence")));
  assert.ok(bad((m) => (delete m.groups.modeles, m)).some((p) => p.includes("modeles")));
  for (const group of Object.values(manifest.groups)) for (const entry of group) assert.ok(ALLOWED_DESTINATIONS.includes(entry.destination));
  const total = Object.values(manifest.groups).flat().length;
  assert.ok(total >= 10, `${total} entrees`);
  assert.ok(!Object.values(manifest.groups).flat().some((e) => e.source === "kenney"), "plus de source impossible a automatiser");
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
    tree_small_02: { name: "Small Tree", tags: ["tree", "plant"], categories: ["nature", "plants"], download_count: 500, authors: { "Jane Doe": "All" } },
    tree_dead_01: { name: "Dead Tree", tags: ["tree", "dead"], categories: ["nature"], download_count: 900, authors: { Someone: "All" } },
    tree_big_01: { name: "Big Tree", tags: ["tree"], categories: ["nature"], download_count: 800, authors: {} },
    bench_01: { name: "Bench", tags: ["bench"], categories: ["furniture"], download_count: 100 },
    tree_alpha: { name: "Alpha Tree", tags: ["tree"], categories: ["nature"], download_count: 800 },
    street_rat: { name: "Street Rat", tags: ["tree", "animal"], categories: ["animals"], download_count: 5000 },
  };
  assert.deepEqual(rankPolyHaven(list, { search: ["tree"], limit: 10 }).map((r) => r.id), ["tree_dead_01", "tree_alpha", "tree_big_01", "tree_small_02"], "tri par popularite puis par nom");
  assert.deepEqual(rankPolyHaven(list, { search: ["tree"], exclude: ["dead"], limit: 2 }).map((r) => r.id), ["tree_alpha", "tree_big_01"], "exclusions et limite");
  assert.deepEqual(rankPolyHaven(list, { search: ["TREE", "plant"] }).map((r) => r.id), ["tree_small_02"], "tous les termes, sans tenir compte des majuscules");
  assert.deepEqual(rankPolyHaven(list, { search: ["spaceship"] }), []);
  assert.deepEqual(rankPolyHaven(null, { search: ["tree"] }), []);
  assert.deepEqual(rankPolyHaven(list, { search: ["tree"], limit: 1 })[0].authors, ["Someone"]);
  assert.deepEqual(rankPolyHaven(list, { search: ["bench"] })[0].authors, [], "auteur inconnu : liste vide");
  assert.ok(!rankPolyHaven(list, { search: ["tree"], limit: 10 }).some((r) => r.id === "street_rat"), "une etiquette seule ne suffit pas : seul le nom, l'identifiant ou la categorie comptent");
  assert.ok(matchesTerm("tree_small_02", "tree") && matchesTerm("Pine Trees", "tree") && matchesTerm("nature/trees", "tree") && matchesTerm("rock_tile_floor", "tiles") && matchesTerm("grass_medium", "grass"), "mots entiers, pluriels compris");
  assert.ok(!matchesTerm("street_lamp_01", "tree") && !matchesTerm("street_rat", "tree") && !matchesTerm("restaurant", "tree") && !matchesTerm("marble_01", "marbles2"), "un morceau de mot ne compte pas : street ne contient pas l'arbre");
  assert.ok(matchesTerm("TREE", "tree") && matchesTerm("tree", "TREE"), "sans tenir compte des majuscules");
  assert.ok(!rankPolyHaven({ street_lamp_01: { name: "Street Lamp", download_count: 9999 } }, { search: ["tree"] }).length, "le cas reel : un lampadaire de rue n'est pas un arbre");
  const byId = pickCandidates(list, { search: ["tree"], exclude: ["dead"], ids: ["bench_01", "tree_big_01", "absent_01", "bench_01"] }, 4);
  assert.deepEqual(byId.map((c) => c.id), ["bench_01", "tree_big_01", "tree_alpha", "tree_small_02"], "les identifiants choisis passent d'abord, les inconnus et doublons sont ignores, puis la recherche complete");
  assert.deepEqual(pickCandidates(list, { search: ["tree"], exclude: [] }, 2).map((c) => c.id), ["tree_dead_01", "tree_alpha"], "sans identifiants : la recherche seule");
  assert.deepEqual(pickCandidates(null, { search: ["tree"], ids: ["x"] }, 3), []);
  assert.equal(pickCandidates(list, { search: ["tree"], ids: ["bench_01", "tree_big_01"] }, 2).length, 2, "jamais plus de candidats que demande, meme avec des identifiants choisis");
  assert.equal(pickCandidates(list, { search: ["tree"], ids: ["bench_01", "tree_big_01", "tree_alpha"] }, 1).length, 1);
  assert.equal(describeCandidates(byId.slice(0, 2)), "bench_01 [furniture] 100 ; tree_big_01 [nature] 800");
  assert.equal(describeCandidates([]), "");
  assert.deepEqual(textureMeta({ id: "t", dimensions: [2000, 2000] }), { id: "t", meters: 2 });
  assert.deepEqual(textureMeta({ id: "t", dimensions: [1500, 3000] }), { id: "t", meters: 3 }, "la plus grande dimension");
  for (const dimensions of [null, undefined, [], [0, 0], [-5, 2000], ["a", 2000], [NaN], [50, 50], [20000, 20000], "2000"]) assert.equal(textureMeta({ id: "t", dimensions }).meters, null, `dimensions inutilisables : ${JSON.stringify(dimensions)}`);
  assert.equal(pickCandidates({ a_b: { name: "A", dimensions: [1000, 1000] } }, { search: ["a"], ids: ["a_b"] }, 1)[0].dimensions[0], 1000, "la taille des textures est transmise avec le candidat");
  assert.deepEqual(rankPolyHaven({ a_b: { name: "A", dimensions: [1000, 1000] }, c_d: { name: "C d" } }, { search: ["a"] })[0].dimensions, [1000, 1000], "aussi via la recherche seule");
  assert.equal(rankPolyHaven({ a_b: { name: "A" } }, { search: ["a"] })[0].dimensions, null);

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
  assert.equal(rawUrl("kayquer/scitizia-pessoas-64", "6b06065b84e0c363e6240922830fc1f3d36131c2", "modelos/marta.glb"), "https://raw.githubusercontent.com/kayquer/scitizia-pessoas-64/6b06065b84e0c363e6240922830fc1f3d36131c2/modelos/marta.glb");
  assert.equal(rawUrl("a/b", "0".repeat(40), "dossier/mon fichier.glb"), `https://raw.githubusercontent.com/a/b/${"0".repeat(40)}/dossier/mon%20fichier.glb`, "les espaces sont encodes");
  assert.throws(() => rawUrl("a/b", "main", "x.glb"), /empreinte/, "une branche n'est pas acceptee : seul un commit immuable");
  assert.throws(() => rawUrl("a/b", "0".repeat(39), "x.glb"));
  assert.throws(() => rawUrl("../b", "0".repeat(40), "x.glb"));
  assert.throws(() => rawUrl("a", "0".repeat(40), "x.glb"));
  assert.throws(() => rawUrl("a/..", "0".repeat(40), "x.glb"));
  assert.throws(() => rawUrl(".hidden/b", "0".repeat(40), "x.glb"));
  assert.throws(() => rawUrl("a/b", "0".repeat(40), "../../x.glb"));
  assert.throws(() => rawUrl("a/b", "0".repeat(40), "/etc/passwd"));
  assert.ok(rawUrl("a/b", "0".repeat(40), "m.glb").startsWith("https://raw.githubusercontent.com/"));
  assert.doesNotThrow(() => assertHttps(rawUrl("a/b", "0".repeat(40), "m.glb")));
  const people = manifest.groups.personnes.find((e) => e.source === "github");
  assert.equal(people.ref.length, 40);
  assert.ok(people.files.length <= 12 && people.files.every((f) => f.startsWith("modelos/") && f.endsWith(".glb")));
  assert.ok(!DEFAULT_GROUPS.includes("personnes") && DEFAULT_GROUPS.includes("textures") && DEFAULT_GROUPS.includes("modeles"), "les personnages ne se telechargent que sur demande explicite");
  ok("fichiers GitHub : adresse brute reconstruite avec encodage, commit immuable obligatoire (pas de branche), depot et chemins verifies, personnages hors du groupe par defaut");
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
    const result = spawnSync(process.execPath, [path.join(PROJECT, "scripts", "fetch-assets.mjs")], { env: { PATH: process.env.PATH, RACINE: root, GROUPE: "personnes", ...env }, encoding: "utf8", timeout: 60000 });
    const files = [];
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : files.push(path.relative(root, path.join(dir, e.name)))));
    walk(root);
    const read = (name) => (fs.existsSync(path.join(root, "assets", name)) ? fs.readFileSync(path.join(root, "assets", name), "utf8") : "");
    const report = read("rapport-telechargement.md");
    const research = read("recherche.md");
    fs.rmSync(root, { recursive: true, force: true });
    return { status: result.status, out: result.stdout + result.stderr, files: files.sort(), report, research };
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
  const source = fs.readFileSync(path.join(PROJECT, "scripts", "fetch-assets.mjs"), "utf8");
  for (const name of ["fetchTexture", "fetchModel", "fetchGithub"]) {
    const body = source.slice(source.indexOf(`async function ${name}(`), source.indexOf("\nasync function ", source.indexOf(`async function ${name}(`) + 10));
    const stop = body.indexOf("if (RECHERCHE)");
    assert.ok(stop > 0, `${name} gere le mode recherche`);
    const before = body.slice(0, stop);
    assert.ok(!/download\(/.test(before.replace(/await download\(entry\.page[^\n]*\n/, "")) && !before.includes("/files/") && !before.includes("sharp("), `${name} ne telecharge ni ne convertit rien avant de sortir en mode recherche`);
  }
  const textureBody = source.slice(source.indexOf("async function fetchTexture("), source.indexOf("\nasync function ", source.indexOf("async function fetchTexture(") + 10));
  assert.ok(/context\.write\(safeJoin\(folder, "meta\.json"\), Buffer\.from\([^;]*textureMeta\(pick\)/.test(textureBody), "chaque texture est livree avec sa taille reelle (meta.json)");
  const github = source.slice(source.indexOf("async function fetchGithub("), source.indexOf("\nasync function ", source.indexOf("async function fetchGithub(") + 10));
  assert.ok(github.indexOf("licenseBody.includes(entry.licenseMarker)") > 0 && github.indexOf("licenseBody.includes(entry.licenseMarker)") < github.indexOf("for (const file of entry.files)"), "la licence du depot est verifiee avant de copier le moindre fichier");
  assert.ok(/needSkin: true, needAnimation: true/.test(github), "un personnage sans squelette ni animation est refuse");
  assert.ok(/rawUrl\(entry\.repo, entry\.ref,/.test(github) && !/entry\.ref\s*\|\|/.test(github) && !/"main"|'main'|HEAD/.test(github), "toujours le commit epingle, jamais une branche");
  assert.ok(/GROUPE === "tous" \? DEFAULT_GROUPS : \[GROUPE\]/.test(source), "le groupe par defaut exclut les personnages");
  assert.ok(/context\.write\(safeJoin\(folder, `LICENSE-\$\{entry\.id\}\.txt`\), Buffer\.from\([^;]*\$\{licenseBody\}/.test(github), "le texte integral de la licence est copie a cote des fichiers");
  const byDefault = run({ GROUPE: "tous" });
  assert.equal(byDefault.status, 0, byDefault.out);
  assert.ok(!byDefault.report.includes("personnes/") && byDefault.report.includes("Groupe : tous"), "le groupe par defaut ne touche pas aux personnages");
  const search = run({ RECHERCHE: "true" });
  assert.equal(search.status, 0, search.out);
  assert.deepEqual(search.files, ["assets/manifest.json", "assets/recherche.md"], "en mode recherche : seulement le fichier de resultats, ni rapport de telechargement ni verrou ni ressource");
  assert.ok(search.report === "" && search.research.includes("Recherche de candidats") && search.research.includes("recherche : rien a faire"));
  assert.ok(search.out.includes("::warning title=Ressources 1::IGNORE") && search.out.includes("recherche : rien a faire"));
  const invalid = run({}, { ...manifest, version: 9 });
  assert.equal(invalid.status, 2);
  assert.ok(invalid.out.includes("Manifeste invalide"));
  const unknownGroup = run({ GROUPE: "nimportequoi" });
  assert.equal(unknownGroup.status, 2);
  ok("script : sans adresse il ne fait rien d'autre qu'un rapport ; licence interdite, auteur absent, adresse non securisee, privee ou invalide : echec net, rien d'ecrit ; manifeste invalide et groupe inconnu : code 2");
}

{
  const valid = { groupe: "modeles", ecrire: true, url_personnage: "https://exemple.org/p.glb", licence_personnage: "CC-BY-4.0", auteur_personnage: "Jane Doe", source_personnage: "https://exemple.org/p", numero: 3 };
  assert.deepEqual(parseDemande(valid), { groupe: "modeles", ecrire: true, recherche: false, url_personnage: "https://exemple.org/p.glb", licence_personnage: "CC-BY-4.0", auteur_personnage: "Jane Doe", source_personnage: "https://exemple.org/p" });
  assert.deepEqual(parseDemande({}), { groupe: "tous", ecrire: false, recherche: false, url_personnage: "", licence_personnage: "CC0-1.0", auteur_personnage: "", source_personnage: "" }, "valeurs par defaut : essai sans ecriture");
  assert.equal(parseDemande({ auteur_personnage: "  Jane  " }).auteur_personnage, "Jane");
  const bad = [
    [null, "objet"], [[], "objet"], ["texte", "objet"],
    [{ groupe: "tout" }, "groupe inconnu"], [{ groupe: ["tous"] }, "groupe inconnu"],
    [{ ecrire: "true" }, "vrai ou faux"], [{ ecrire: 1 }, "vrai ou faux"],
    [{ licence_personnage: "MIT" }, "licence"], [{ licence_personnage: 5 }, "texte"],
    [{ auteur_personnage: "A\nB" }, "saut de ligne"], [{ url_personnage: "https://x.example/\r\nevil=1" }, "saut de ligne"], [{ source_personnage: "a\0b" }, "saut de ligne"],
    [{ auteur_personnage: "x".repeat(121) }, "trop long"], [{ url_personnage: "x".repeat(501) }, "trop long"],
    [{ recherche: "oui" }, "vrai ou faux"], [{ recherche: true, ecrire: true }, "ensemble"],
    [{ numero: 1.5 }, "entier"], [{ numero: "1" }, "entier"], [{ pirate: 1 }, "champ inconnu"],
  ];
  for (const [input, expected] of bad) assert.throws(() => parseDemande(input), new RegExp(expected), JSON.stringify(input));
  const lines = outputLines(parseDemande(valid));
  assert.equal(lines.length, 7);
  assert.ok(lines.every((line) => !/[\r\n]/.test(line) && /^[a-z_]+=/.test(line)), "une ligne par champ, sans saut de ligne");
  assert.deepEqual(demandeFromEnv({ INPUT_GROUPE: "textures", INPUT_ECRIRE: "true" }), { ...parseDemande({}), groupe: "textures", ecrire: true });
  assert.deepEqual(demandeFromEnv({}), parseDemande({}), "dispatch sans entree : valeurs par defaut");
  assert.equal(demandeFromEnv({ INPUT_ECRIRE: "false" }).ecrire, false);
  assert.throws(() => demandeFromEnv({ INPUT_ECRIRE: "peut-etre" }), /vrai ou faux/);
  assert.throws(() => demandeFromEnv({ INPUT_GROUPE: "x" }), /groupe inconnu/);
  const stored = JSON.parse(fs.readFileSync(path.join(PROJECT, "assets", "demande.json"), "utf8"));
  const chosen = Object.values(manifest.groups).flat().filter((e) => e.ids);
  assert.ok(chosen.length >= 8 && chosen.every((e) => e.ids.length >= 1 && e.ids.length <= 4), "identifiants choisis dans le manifeste");
  assert.doesNotThrow(() => parseDemande(stored), "le fichier de demande du depot est valide");
  assert.ok(Number.isInteger(stored.numero) && stored.numero >= 1 && !(stored.ecrire && stored.recherche), "le numero de demande est present (il force un nouveau lancement)");
  assert.equal(demandeFromEnv({ INPUT_RECHERCHE: "true" }).recherche, true);
  assert.equal(demandeFromEnv({ INPUT_RECHERCHE: "false" }).recherche, false);
  assert.throws(() => demandeFromEnv({ INPUT_RECHERCHE: "true", INPUT_ECRIRE: "true" }), /ensemble/);
  const read = (env, content) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "ali-demande-"));
    fs.mkdirSync(path.join(root, "assets"));
    if (content !== undefined) fs.writeFileSync(path.join(root, "assets", "demande.json"), content);
    const result = spawnSync(process.execPath, [path.join(PROJECT, "scripts", "lire-demande.mjs")], { env: { PATH: process.env.PATH, RACINE: root, ...env }, encoding: "utf8" });
    fs.rmSync(root, { recursive: true, force: true });
    return result;
  };
  const pushed = read({ EVENEMENT: "push" }, JSON.stringify({ groupe: "personnes", ecrire: true }));
  assert.equal(pushed.status, 0, pushed.stderr);
  assert.ok(pushed.stdout.includes("groupe=personnes\n") && pushed.stdout.includes("ecrire=true\n"));
  const dispatched = read({ EVENEMENT: "workflow_dispatch", INPUT_GROUPE: "textures", INPUT_ECRIRE: "true" }, "pas du json");
  assert.equal(dispatched.status, 0, "un lancement manuel ne lit pas le fichier");
  assert.ok(dispatched.stdout.includes("groupe=textures"));
  for (const content of ["pas du json", "{\"groupe\":\"x\"}", "[]", undefined]) {
    const result = read({ EVENEMENT: "push" }, content);
    assert.equal(result.status, 2, String(content));
    assert.ok(result.stderr.includes("Demande invalide") && result.stdout === "", "rien n'est transmis au workflow quand la demande est invalide");
  }
  ok("demande : valeurs par defaut sures (essai sans ecriture), groupe, licence, booleen, champs inconnus, sauts de ligne et longueurs controles, sortie sans injection possible, lancement manuel et par fichier, fichier du depot valide, demande invalide : rien n'est transmis");
}

{
  const yaml = fs.readFileSync(path.join(PROJECT, ".github", "workflows", "ressources-libres.yml"), "utf8");
  const blocks = [...yaml.matchAll(/ run: (\|\n)?([\s\S]*?)(?=\n {6}- |\n {8}\w+:|$)/g)].map((m) => m[2]);
  assert.ok(blocks.length >= 5, "les etapes de commande sont reperees");
  assert.ok(blocks.every((block) => !block.includes("${{")), "aucune expression GitHub dans un script shell : tout passe par l'environnement");
  for (const line of yaml.split("\n").filter((l) => /uses:/.test(l))) assert.match(line, /@[0-9a-f]{40}$/, `action non epinglee : ${line.trim()}`);
  assert.match(yaml, /permissions:\n\s+contents: write/);
  assert.ok(!/pull_request|schedule:/.test(yaml), "ni demande de fusion ni planification");
  assert.match(yaml, /workflow_dispatch:/);
  assert.match(yaml, /push:\n\s+branches:\n\s+- book-musee\n\s+paths:\n\s+- assets\/demande\.json\n\s+workflow_dispatch:/, "le seul declenchement automatique est la modification du fichier de demande sur book-musee");
  assert.match(yaml, /timeout-minutes: \d+/);
  assert.match(yaml, /concurrency:/);
  assert.ok(!/(^|\s)#/.test(yaml.replace(/\$\{\{[^}]*\}\}/g, "")), "aucun commentaire dans le workflow");
  assert.ok(/@gltf-transform\/core@\d+\.\d+\.\d+ /.test(yaml) && !/@latest|@\^|@~/.test(yaml), "versions des outils epinglees exactement");
  assert.ok(/--ignore-scripts/.test(yaml.split("\n").find((l) => l.includes("gltf-transform"))), "installation sans scripts d'installation");
  for (const key of ["URL_PERSONNAGE", "LICENCE_PERSONNAGE", "AUTEUR_PERSONNAGE", "SOURCE_PERSONNAGE", "GROUPE"]) assert.match(yaml, new RegExp(`${key}: \\$\\{\\{ steps\\.demande\\.outputs\\.`), `${key} vient de la demande validee`);
  assert.match(yaml, /RECHERCHE: \$\{\{ steps\.demande\.outputs\.recherche \}\}/);
  for (const key of ["GROUPE", "ECRIRE", "RECHERCHE", "URL_PERSONNAGE", "LICENCE_PERSONNAGE", "AUTEUR_PERSONNAGE", "SOURCE_PERSONNAGE"]) assert.match(yaml, new RegExp(`INPUT_${key}: \\$\\{\\{ inputs\\.`));
  assert.ok(!/ (GROUPE|URL_PERSONNAGE|LICENCE_PERSONNAGE|AUTEUR_PERSONNAGE|SOURCE_PERSONNAGE): \$\{\{ inputs\./.test(yaml), "le script de telechargement ne lit jamais directement les entrees brutes");
  assert.match(yaml, /if: \$\{\{ always\(\) && \(steps\.demande\.outputs\.ecrire == 'true' \|\| steps\.demande\.outputs\.recherche == 'true'\) \}\}/, "l'enregistrement se fait meme si une ressource echoue, et pour une recherche, mais jamais pour un essai a blanc");
  assert.ok(yaml.indexOf("Lire la demande") < yaml.indexOf("npm ci"), "la demande est validee avant toute installation");
  assert.ok(/git pull --rebase/.test(yaml) && /git push/.test(yaml));
  assert.ok(!/--force|-f /.test(yaml.replace("rm -f", "")), "aucun push force");
  assert.equal([...yaml.matchAll(/git add --all -- "\$chemin"/g)].length, 1);
  const list = yaml.match(/for chemin in ([^;]+); do/)[1].split(" ");
  assert.ok(list.every((p) => p.startsWith("public/") || p.startsWith("assets/")), "seuls public/ et assets/ sont enregistres");
  assert.ok(!list.includes("assets/demande.json"), "le fichier de demande n'est jamais reecrit par le workflow : pas de boucle");
  ok("workflow : declenchement par fichier de demande sur book-musee ou a la main, aucune expression dans un script shell, demande validee avant tout, actions epinglees par empreinte, outils epingles et sans scripts, droits d'ecriture limites, push sans force, seuls public/ et assets/ enregistres, pas de boucle, aucun commentaire");
}

console.log("\nTous les tests passent (10 groupes de verifications).");
