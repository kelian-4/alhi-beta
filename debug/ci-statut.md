# Statut du dernier run CI

- **Verdict** : ECHEC
- **Run** : https://github.com/kelian-4/alhi-beta/actions/runs/39227329383
- **Branche** : dev
- **Commit** : b95aa5e
- **Declencheur** : push
- **Date (UTC)** : 2026-10-19T09:06:13.343Z
- **Resultat build / deploy** : failure / skipped
- **Premiere etape en echec** : build / Setup Pages

## Etapes

### Job `build` : failure

| # | Etape | Resultat | Duree |
|---|---|---|---|
| 1 | Set up job | success | 1 s |
| 2 | Checkout | success | 3 s |
| 3 | Setup Node | success | 7 s |
| 4 | Install dependencies | success | 5 s |
| 5 | Tester le connecteur Google Drive (serveur factice, sans reseau) | success | 1 s |
| 6 | Tester le comportement avec des donnees incompletes (placeholders, sans reseau) | success | 0 s |
| 7 | Synchroniser l'archive depuis Google Drive (si configure) | success | 68 s |
| 8 | Dry-build (validation des donnees) | success | 1 s |
| 9 | Demo des cas invalides (doit reussir a les bloquer) | success | 0 s |
| 10 | Copier les assets (photos, PDF) | success | 0 s |
| 11 | Build Astro | success | 3 s |
| 12 | Setup Pages | failure | 1 s |
| 13 | Upload artifact | skipped | 0 s |
| 25 | Post Setup Node | skipped | 0 s |
| 26 | Post Checkout | success | 1 s |
| 27 | Complete job | success | 0 s |

### Job `deploy` : skipped

## Extrait des erreurs (job `build`)

```
Assets copies vers public/data/ pour 2 periode(s).
[36;1mnpx astro build[0m
shell: /usr/bin/bash -e ***0***
env:
  ARCHIVE_DATA_ROOT: /home/runner/work/alhi-beta/alhi-beta/.drive-data
09:06:01 [types] Generated 59ms
09:06:01 [build] output: "static"
09:06:01 [build] directory: /home/runner/work/alhi-beta/alhi-beta/dist/
09:06:01 [build] Collecting build info...
09:06:01 [build] ✓ Completed in 70ms.
09:06:01 [build] Building static entrypoints...
09:06:02 [vite] [32m✓ built in 1.47s[39m
09:06:02 [build] ✓ Completed in 1.53s.

 generating static routes 
09:06:02 ▶ src/pages/cours/index.astro
09:06:02   └─ /cours/index.html (+18ms)
09:06:02 ▶ src/pages/frise.astro
09:06:02   └─ /frise/index.html (+12ms)
09:06:02 ▶ src/pages/home.astro
09:06:02   └─ /home/index.html (+3ms)
09:06:02 ▶ src/pages/index.astro
09:06:02   └─ /index.html (+2ms)
09:06:02 ▶ src/pages/promo/[periode].astro
09:06:02   ├─ /promo/2025-2026/index.html (+6ms)
09:06:02   └─ /promo/2026-2027/index.html (+3ms)
09:06:02 ✓ Completed in 59ms.

09:06:02 [build] 6 page(s) built in 1.67s
09:06:02 [build] Complete!
with:
  token: ***
  enablement: false
env:
  ARCHIVE_DATA_ROOT: /home/runner/work/alhi-beta/alhi-beta/.drive-data
ERREUR : Get Pages site failed. Please verify that the repository has Pages enabled and configured to build using GitHub Actions, or consider exploring the `enablement` parameter for this action. Error: Not Found - https://docs.github.com/rest/pages/pages#get-a-apiname-pages-site
ERREUR : HttpError: Not Found - https://docs.github.com/rest/pages/pages#get-a-apiname-pages-site
```

_Fichier genere automatiquement par `scripts/ci-statut.mjs` apres chaque run sur `dev`._
