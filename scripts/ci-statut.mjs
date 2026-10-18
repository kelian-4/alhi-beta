// Ecrit debug/ci-statut.md : resume lisible du run GitHub Actions en cours
// (etapes, durees, et extrait des erreurs si une etape a echoue).
// Execute par le job "ci-statut" de .github/workflows/deploy.yml, qui commit
// ensuite le fichier sur la branche dev. Rien d'autre ne depend de ce script.
//
// Variables : GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_SHA,
// GITHUB_REF_NAME, GITHUB_EVENT_NAME (fournies par Actions) ;
// RESULT_BUILD, RESULT_DEPLOY (resultats des jobs, passes par le workflow).

import { mkdirSync, writeFileSync } from "node:fs";

const env = process.env;
const API = env.GITHUB_API_URL || "https://api.github.com";
const SERVER = env.GITHUB_SERVER_URL || "https://github.com";
const repo = env.GITHUB_REPOSITORY;
const runId = env.GITHUB_RUN_ID;
const OUT_DIR = "debug";
const OUT_FILE = `${OUT_DIR}/ci-statut.md`;
const MAX_ERROR_LINES = 120;
const CONTEXT_BEFORE_ERROR = 40;
const MAX_LINE_LENGTH = 300;

if (!env.GITHUB_TOKEN || !repo || !runId) {
  console.error("GITHUB_TOKEN, GITHUB_REPOSITORY et GITHUB_RUN_ID sont requis.");
  process.exit(1);
}

const headers = {
  Authorization: `Bearer ${env.GITHUB_TOKEN}`,
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
};

async function getJson(path) {
  const res = await fetch(`${API}${path}`, { headers });
  if (!res.ok) throw new Error(`${path} : HTTP ${res.status}`);
  return res.json();
}

// Le journal est servi via une redirection vers une URL pre-signee ; fetch
// retire l'en-tete Authorization lors d'une redirection vers un autre domaine.
async function getJobLog(jobId) {
  const res = await fetch(`${API}/repos/${repo}/actions/jobs/${jobId}/logs`, {
    headers,
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`journal du job ${jobId} : HTTP ${res.status}`);
  return res.text();
}

function extraitErreurs(log) {
  const lines = log
    .split(/\r?\n/)
    .map((l) => l.replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z\s?/, ""))
    .map((l) => (l.length > MAX_LINE_LENGTH ? l.slice(0, MAX_LINE_LENGTH) + "…" : l));
  const idx = [];
  lines.forEach((l, i) => {
    if (l.includes("##[error]")) idx.push(i);
  });
  if (idx.length === 0) return null;
  const start = Math.max(0, idx[0] - CONTEXT_BEFORE_ERROR);
  const end = idx[idx.length - 1] + 1;
  let out = lines.slice(start, end);
  if (out.length > MAX_ERROR_LINES) out = out.slice(out.length - MAX_ERROR_LINES);
  return out
    .map((l) => l.replace("##[error]", "ERREUR : "))
    .filter((l) => !l.startsWith("##[group]") && !l.startsWith("##[endgroup]"))
    .join("\n");
}

function duree(a, b) {
  if (!a || !b) return "";
  const s = Math.round((new Date(b) - new Date(a)) / 1000);
  return `${s} s`;
}

const jobsData = await getJson(`/repos/${repo}/actions/runs/${runId}/jobs?per_page=100`);
// Le job "ci-statut" lui-meme est en cours : on ne l'affiche pas.
const jobs = jobsData.jobs.filter((j) => j.name !== "ci-statut");

const lignes = [];
let premiereEtapeEnEchec = null;
const extraits = [];

for (const job of jobs) {
  lignes.push(`### Job \`${job.name}\` : ${job.conclusion || job.status}`);
  if (job.steps && job.steps.length) {
    lignes.push("", "| # | Etape | Resultat | Duree |", "|---|---|---|---|");
    for (const s of job.steps) {
      lignes.push(`| ${s.number} | ${s.name} | ${s.conclusion || s.status} | ${duree(s.started_at, s.completed_at)} |`);
      if (s.conclusion === "failure" && !premiereEtapeEnEchec) {
        premiereEtapeEnEchec = `${job.name} / ${s.name}`;
      }
    }
  }
  lignes.push("");
  if (job.conclusion === "failure") {
    try {
      const extrait = extraitErreurs(await getJobLog(job.id));
      extraits.push({
        job: job.name,
        texte: extrait || "(aucune ligne d'erreur trouvee dans le journal)",
      });
    } catch (e) {
      extraits.push({ job: job.name, texte: `(journal indisponible : ${e.message})` });
    }
  }
}

const echec = [env.RESULT_BUILD, env.RESULT_DEPLOY].some((r) => r === "failure" || r === "cancelled");
const verdict = echec ? "ECHEC" : "SUCCES";

const md = [
  "# Statut du dernier run CI",
  "",
  `- **Verdict** : ${verdict}`,
  `- **Run** : ${SERVER}/${repo}/actions/runs/${runId}`,
  `- **Branche** : ${env.GITHUB_REF_NAME || "?"}`,
  `- **Commit** : ${(env.GITHUB_SHA || "").slice(0, 7)}`,
  `- **Declencheur** : ${env.GITHUB_EVENT_NAME || "?"}`,
  `- **Date (UTC)** : ${new Date().toISOString()}`,
  `- **Resultat build / deploy** : ${env.RESULT_BUILD || "?"} / ${env.RESULT_DEPLOY || "?"}`,
  premiereEtapeEnEchec ? `- **Premiere etape en echec** : ${premiereEtapeEnEchec}` : null,
  "",
  "## Etapes",
  "",
  ...lignes,
  ...extraits.flatMap((e) => ["## Extrait des erreurs (job `" + e.job + "`)", "", "```", e.texte, "```", ""]),
  "_Fichier genere automatiquement par `scripts/ci-statut.mjs` apres chaque run sur `dev`._",
  "",
]
  .filter((l) => l !== null)
  .join("\n");

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(OUT_FILE, md);
console.log(`${OUT_FILE} ecrit (${verdict}).`);
