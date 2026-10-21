# Statut du dernier run CI

- **Verdict** : ECHEC
- **Run** : https://github.com/kelian-4/alhi-beta/actions/runs/39546811992
- **Branche** : dev
- **Commit** : a19a7d6
- **Declencheur** : push
- **Date (UTC)** : 2026-10-21T04:57:43.474Z
- **Resultat build / deploy** : failure / skipped
- **Premiere etape en echec** : build / Setup Pages

## Etapes

### Job `build` : failure

| # | Etape | Resultat | Duree |
|---|---|---|---|
| 1 | Set up job | success | 1 s |
| 2 | Checkout | success | 3 s |
| 3 | Setup Node | success | 8 s |
| 4 | Install dependencies | success | 6 s |
| 5 | Tester le connecteur Google Drive (serveur factice, sans reseau) | success | 1 s |
| 6 | Tester le comportement avec des donnees incompletes (placeholders, sans reseau) | success | 1 s |
| 7 | Synchroniser l'archive depuis Google Drive (si configure) | success | 8 s |
| 8 | Dry-build (validation des donnees) | success | 0 s |
| 9 | Demo des cas invalides (doit reussir a les bloquer) | success | 1 s |
| 10 | Copier les assets (photos, PDF) | success | 0 s |
| 11 | Build Astro | success | 3 s |
| 12 | Setup Pages | failure | 0 s |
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
04:57:31 [types] Generated 59ms
04:57:31 [build] output: "static"
04:57:31 [build] directory: /home/runner/work/alhi-beta/alhi-beta/dist/
04:57:31 [build] Collecting build info...
04:57:31 [build] ✓ Completed in 69ms.
04:57:31 [build] Building static entrypoints...
04:57:33 [vite] [32m✓ built in 1.46s[39m
04:57:33 [build] ✓ Completed in 1.50s.

 generating static routes 
04:57:33 ▶ src/pages/cours/index.astro
04:57:33   └─ /cours/index.html (+17ms)
04:57:33 ▶ src/pages/frise.astro
04:57:33   └─ /frise/index.html (+6ms)
04:57:33 ▶ src/pages/home.astro
04:57:33   └─ /home/index.html (+2ms)
04:57:33 ▶ src/pages/index.astro
04:57:33   └─ /index.html (+2ms)
04:57:33 ▶ src/pages/promo/[periode].astro
04:57:33   ├─ /promo/2025-2026/index.html (+6ms)
04:57:33   └─ /promo/2026-2027/index.html (+3ms)
04:57:33 ✓ Completed in 50ms.

04:57:33 [build] 6 page(s) built in 1.63s
04:57:33 [build] Complete!
with:
  token: ***
  enablement: false
env:
  ARCHIVE_DATA_ROOT: /home/runner/work/alhi-beta/alhi-beta/.drive-data
ERREUR : Get Pages site failed. Please verify that the repository has Pages enabled and configured to build using GitHub Actions, or consider exploring the `enablement` parameter for this action. Error: Not Found - https://docs.github.com/rest/pages/pages#get-a-apiname-pages-site
ERREUR : HttpError: Not Found - https://docs.github.com/rest/pages/pages#get-a-apiname-pages-site
```

_Fichier genere automatiquement par `scripts/ci-statut.mjs` apres chaque run sur `dev`._
