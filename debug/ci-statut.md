# Statut du dernier run CI

- **Verdict** : ECHEC
- **Run** : https://github.com/kelian-4/alhi-beta/actions/runs/39133700709
- **Branche** : dev
- **Commit** : a717654
- **Declencheur** : push
- **Date (UTC)** : 2026-10-18T13:56:28.742Z
- **Resultat build / deploy** : failure / skipped
- **Premiere etape en echec** : build / Setup Pages

## Etapes

### Job `build` : failure

| # | Etape | Resultat | Duree |
|---|---|---|---|
| 1 | Set up job | success | 2 s |
| 2 | Checkout | success | 4 s |
| 3 | Setup Node | success | 10 s |
| 4 | Install dependencies | success | 3 s |
| 5 | Tester le connecteur Google Drive (serveur factice, sans reseau) | success | 1 s |
| 6 | Tester le comportement avec des donnees incompletes (placeholders, sans reseau) | success | 0 s |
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
13:56:15 [types] Generated 54ms
13:56:15 [build] output: "static"
13:56:15 [build] directory: /home/runner/work/alhi-beta/alhi-beta/dist/
13:56:15 [build] Collecting build info...
13:56:15 [build] ✓ Completed in 60ms.
13:56:15 [build] Building static entrypoints...
13:56:16 [vite] [32m✓ built in 938ms[39m
13:56:16 [build] ✓ Completed in 962ms.

 generating static routes 
13:56:16 ▶ src/pages/cours/index.astro
13:56:16   └─ /cours/index.html (+8ms)
13:56:16 ▶ src/pages/frise.astro
13:56:16   └─ /frise/index.html (+2ms)
13:56:16 ▶ src/pages/home.astro
13:56:16   └─ /home/index.html (+1ms)
13:56:16 ▶ src/pages/index.astro
13:56:16   └─ /index.html (+1ms)
13:56:16 ▶ src/pages/promo/[periode].astro
13:56:16   ├─ /promo/2025-2026/index.html (+2ms)
13:56:16   └─ /promo/2026-2027/index.html (+2ms)
13:56:16 ✓ Completed in 24ms.

13:56:16 [build] 6 page(s) built in 1.05s
13:56:16 [build] Complete!
with:
  token: ***
  enablement: false
env:
  ARCHIVE_DATA_ROOT: /home/runner/work/alhi-beta/alhi-beta/.drive-data
ERREUR : Get Pages site failed. Please verify that the repository has Pages enabled and configured to build using GitHub Actions, or consider exploring the `enablement` parameter for this action. Error: Not Found - https://docs.github.com/rest/pages/pages#get-a-apiname-pages-site
ERREUR : HttpError: Not Found - https://docs.github.com/rest/pages/pages#get-a-apiname-pages-site
```

_Fichier genere automatiquement par `scripts/ci-statut.mjs` apres chaque run sur `dev`._
