# Statut du dernier run CI

- **Verdict** : ECHEC
- **Run** : https://github.com/kelian-4/alhi-beta/actions/runs/39089943617
- **Branche** : dev
- **Commit** : e94f775
- **Declencheur** : push
- **Date (UTC)** : 2026-10-18T02:24:47.529Z
- **Resultat build / deploy** : failure / skipped
- **Premiere etape en echec** : build / Dry-build (validation des donnees)

## Etapes

### Job `build` : failure

| # | Etape | Resultat | Duree |
|---|---|---|---|
| 1 | Set up job | success | 2 s |
| 2 | Checkout | success | 2 s |
| 3 | Setup Node | success | 6 s |
| 4 | Install dependencies | success | 7 s |
| 5 | Tester le connecteur Google Drive (serveur factice, sans reseau) | success | 1 s |
| 6 | Synchroniser l'archive depuis Google Drive (si configure) | success | 9 s |
| 7 | Dry-build (validation des donnees) | failure | 0 s |
| 8 | Demo des cas invalides (doit reussir a les bloquer) | skipped | 0 s |
| 9 | Copier les assets (photos, PDF) | skipped | 0 s |
| 10 | Build Astro | skipped | 0 s |
| 11 | Setup Pages | skipped | 0 s |
| 12 | Upload artifact | skipped | 0 s |
| 23 | Post Setup Node | skipped | 0 s |
| 24 | Post Checkout | success | 1 s |
| 25 | Complete job | success | 0 s |

### Job `deploy` : skipped

## Extrait des erreurs (job `build`)

```
  OK  colonne manquante et fichier non Excel : messages precis
  OK  cle absente / invalide / incomplete : erreurs claires ; l'URL du dossier est acceptee a la place de l'id

Tous les tests passent (13 verifications).
[36;1mif [ -n "$GOOGLE_SERVICE_ACCOUNT_JSON" ] && [ -n "$DRIVE_ROOT_FOLDER_ID" ]; then[0m
[36;1m  node scripts/sync-drive.mjs[0m
[36;1m  echo "ARCHIVE_DATA_ROOT=$GITHUB_WORKSPACE/.drive-data" >> "$GITHUB_ENV"[0m
[36;1melse[0m
[36;1m  echo "Google Drive non configure : utilisation des fixtures locales (beta)."[0m
[36;1mfi[0m
shell: /usr/bin/bash -e ***0***
env:
  GOOGLE_SERVICE_ACCOUNT_JSON: ***
  DRIVE_ROOT_FOLDER_ID: 17l-xCMc1WWt3zft9s8HDr6KS3IhDE_ne
Synchronisation Google Drive -> /home/runner/work/alhi-beta/alhi-beta/.drive-data
-> 2025-2026
   14 etudiant(s), 7 membre(s) de la direction, 0 photo(s), 0 cours (0 PDF)
-> 2026-2027
   18 etudiant(s), 7 membre(s) de la direction, 0 photo(s), 0 cours (0 PDF)

OK : 2 promotion(s) synchronisee(s).
[36;1mnpm run dry-build[0m
shell: /usr/bin/bash -e ***0***
env:
  ARCHIVE_DATA_ROOT: /home/runner/work/alhi-beta/alhi-beta/.drive-data

> alhi-beta@0.1.0 dry-build
> node scripts/dry-build.mjs

Dry-build : validation des donnees dans /home/runner/work/alhi-beta/alhi-beta/.drive-data


ECHEC DU DRY-BUILD
[2025-2026] Photo manquante pour l'etudiant "EMAK_B" (Essono Mangwi Aries Kelian, filiere Prepa_Business). Fichier attendu : photo/Prepa_Business/EMAK_B.jpg

Build interrompu : corrige le probleme ci-dessus avant de relancer.
ERREUR : Process completed with exit code 1.
```

_Fichier genere automatiquement par `scripts/ci-statut.mjs` apres chaque run sur `dev`._
