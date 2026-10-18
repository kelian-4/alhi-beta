# Statut du dernier run CI

- **Verdict** : ECHEC
- **Run** : https://github.com/kelian-4/alhi-beta/actions/runs/39132262682
- **Branche** : dev
- **Commit** : e25616d
- **Declencheur** : push
- **Date (UTC)** : 2026-10-18T13:36:55.676Z
- **Resultat build / deploy** : failure / skipped
- **Premiere etape en echec** : build / Setup Pages

## Etapes

### Job `build` : failure

| # | Etape | Resultat | Duree |
|---|---|---|---|
| 1 | Set up job | success | 3 s |
| 2 | Checkout | success | 6 s |
| 3 | Setup Node | success | 8 s |
| 4 | Install dependencies | success | 4 s |
| 5 | Tester le connecteur Google Drive (serveur factice, sans reseau) | success | 0 s |
| 6 | Tester le comportement avec des donnees incompletes (placeholders, sans reseau) | success | 1 s |
| 7 | Synchroniser l'archive depuis Google Drive (si configure) | success | 7 s |
| 8 | Dry-build (validation des donnees) | success | 0 s |
| 9 | Demo des cas invalides (doit reussir a les bloquer) | success | 0 s |
| 10 | Copier les assets (photos, PDF) | success | 0 s |
| 11 | Build Astro | success | 2 s |
| 12 | Setup Pages | failure | 1 s |
| 13 | Upload artifact | skipped | 0 s |
| 25 | Post Setup Node | skipped | 0 s |
| 26 | Post Checkout | success | 0 s |
| 27 | Complete job | success | 0 s |

### Job `deploy` : skipped

## Extrait des erreurs (job `build`)

```
Assets copies vers public/data/ pour 2 periode(s).
[36;1mnpx astro build[0m
shell: /usr/bin/bash -e ***0***
env:
  ARCHIVE_DATA_ROOT: /home/runner/work/alhi-beta/alhi-beta/.drive-data
13:36:41 [types] Generated 54ms
13:36:41 [build] output: "static"
13:36:41 [build] directory: /home/runner/work/alhi-beta/alhi-beta/dist/
13:36:41 [build] Collecting build info...
13:36:41 [build] ✓ Completed in 62ms.
13:36:41 [build] Building static entrypoints...
13:36:42 [vite] [32m✓ built in 1.11s[39m
13:36:42 [build] ✓ Completed in 1.14s.

 generating static routes 
13:36:42 ▶ src/pages/cours/index.astro
13:36:42   └─ /cours/index.html (+9ms)
13:36:42 ▶ src/pages/frise.astro
13:36:42   └─ /frise/index.html (+2ms)
13:36:42 ▶ src/pages/home.astro
13:36:42   └─ /home/index.html (+1ms)
13:36:42 ▶ src/pages/index.astro
13:36:42   └─ /index.html (+1ms)
13:36:42 ▶ src/pages/promo/[periode].astro
13:36:42   ├─ /promo/2025-2026/index.html (+2ms)
13:36:42   └─ /promo/2026-2027/index.html (+2ms)
13:36:42 ✓ Completed in 28ms.

13:36:42 [build] 6 page(s) built in 1.24s
13:36:42 [build] Complete!
with:
  token: ***
  enablement: false
env:
  ARCHIVE_DATA_ROOT: /home/runner/work/alhi-beta/alhi-beta/.drive-data
ERREUR : Get Pages site failed. Please verify that the repository has Pages enabled and configured to build using GitHub Actions, or consider exploring the `enablement` parameter for this action. Error: Not Found - https://docs.github.com/rest/pages/pages#get-a-apiname-pages-site
ERREUR : HttpError: Not Found - https://docs.github.com/rest/pages/pages#get-a-apiname-pages-site
```

_Fichier genere automatiquement par `scripts/ci-statut.mjs` apres chaque run sur `dev`._
