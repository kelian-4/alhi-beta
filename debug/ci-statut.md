# Statut du dernier run CI

- **Verdict** : ECHEC
- **Run** : https://github.com/kelian-4/alhi-beta/actions/runs/39090625402
- **Branche** : dev
- **Commit** : c8705e5
- **Declencheur** : push
- **Date (UTC)** : 2026-10-18T02:36:05.031Z
- **Resultat build / deploy** : failure / skipped
- **Premiere etape en echec** : build / Setup Pages

## Etapes

### Job `build` : failure

| # | Etape | Resultat | Duree |
|---|---|---|---|
| 1 | Set up job | success | 2 s |
| 2 | Checkout | success | 3 s |
| 3 | Setup Node | success | 8 s |
| 4 | Install dependencies | success | 5 s |
| 5 | Tester le connecteur Google Drive (serveur factice, sans reseau) | success | 1 s |
| 6 | Tester le comportement avec des donnees incompletes (placeholders, sans reseau) | success | 0 s |
| 7 | Synchroniser l'archive depuis Google Drive (si configure) | success | 7 s |
| 8 | Dry-build (validation des donnees) | success | 1 s |
| 9 | Demo des cas invalides (doit reussir a les bloquer) | success | 0 s |
| 10 | Copier les assets (photos, PDF) | success | 0 s |
| 11 | Build Astro | success | 3 s |
| 12 | Setup Pages | failure | 0 s |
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
02:35:48 [types] Generated 43ms
02:35:48 [build] output: "static"
02:35:48 [build] directory: /home/runner/work/alhi-beta/alhi-beta/dist/
02:35:48 [build] Collecting build info...
02:35:48 [build] ✓ Completed in 52ms.
02:35:48 [build] Building static entrypoints...
02:35:49 [vite] [32m✓ built in 1.38s[39m
02:35:49 [build] ✓ Completed in 1.41s.

 generating static routes 
02:35:49 ▶ src/pages/cours/index.astro
02:35:49   └─ /cours/index.html (+8ms)
02:35:49 ▶ src/pages/frise.astro
02:35:49   └─ /frise/index.html (+3ms)
02:35:49 ▶ src/pages/home.astro
02:35:49   └─ /home/index.html (+1ms)
02:35:49 ▶ src/pages/index.astro
02:35:49   └─ /index.html (+1ms)
02:35:49 ▶ src/pages/promo/[periode].astro
02:35:49   ├─ /promo/2025-2026/index.html (+2ms)
02:35:49   └─ /promo/2026-2027/index.html (+4ms)
02:35:49 ✓ Completed in 29ms.

02:35:49 [build] 6 page(s) built in 1.50s
02:35:49 [build] Complete!
with:
  token: ***
  enablement: false
env:
  ARCHIVE_DATA_ROOT: /home/runner/work/alhi-beta/alhi-beta/.drive-data
ERREUR : Get Pages site failed. Please verify that the repository has Pages enabled and configured to build using GitHub Actions, or consider exploring the `enablement` parameter for this action. Error: Not Found - https://docs.github.com/rest/pages/pages#get-a-apiname-pages-site
ERREUR : HttpError: Not Found - https://docs.github.com/rest/pages/pages#get-a-apiname-pages-site
```

_Fichier genere automatiquement par `scripts/ci-statut.mjs` apres chaque run sur `dev`._
