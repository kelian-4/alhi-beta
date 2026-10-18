# Statut du dernier run CI

- **Verdict** : ECHEC
- **Run** : https://github.com/kelian-4/alhi-beta/actions/runs/39089768764
- **Branche** : dev
- **Commit** : 77e6f23
- **Declencheur** : push
- **Date (UTC)** : 2026-10-18T02:21:37.458Z
- **Resultat build / deploy** : failure / skipped
- **Premiere etape en echec** : build / Synchroniser l'archive depuis Google Drive (si configure)

## Etapes

### Job `build` : failure

| # | Etape | Resultat | Duree |
|---|---|---|---|
| 1 | Set up job | success | 1 s |
| 2 | Checkout | success | 2 s |
| 3 | Setup Node | success | 7 s |
| 4 | Install dependencies | success | 5 s |
| 5 | Tester le connecteur Google Drive (serveur factice, sans reseau) | success | 1 s |
| 6 | Synchroniser l'archive depuis Google Drive (si configure) | failure | 2 s |
| 7 | Dry-build (validation des donnees) | skipped | 0 s |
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

> alhi-beta@0.1.0 test:drive
> node scripts/test-sync-drive.mjs

Test du connecteur Google Drive (faux serveur local)

  OK  authentification (JWT RS256 verifie par le serveur) + synchro de la promotion 2025-2026
  OK  l'erreur serveur 503 passagere est reessayee, et le listage pagine (2 par page) est complet
  OK  les feuilles Excel deviennent des JSON au format des fixtures (colonnes et valeurs)
  OK  photos, PDF et metadata.json sont identiques a la source, octet pour octet (10 fichiers)
  OK  le dossier qui n'est pas une promotion est ignore, et aucun dossier temporaire ne reste
  OK  le vrai dry-build valide les donnees synchronisees
  OK  les Google Sheets natifs (nom sans extension) sont exportes puis lus comme des Excel
  OK  jeton refuse (401) : erreur claire, et l'ancien dossier synchronise est intact
  OK  dossier racine introuvable (404) : le message explique de partager le dossier avec le compte de service
  OK  signature invalide refusee par Google, et cle privee illisible signalee clairement
  OK  en-tete "Prénom" accepte, nombre converti en texte, ligne vide ignoree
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

ERREUR : [2025-2026] sheet_admin.xlsx : colonne(s) manquante(s) : Periode.
   Colonnes attendues : Nom, Prenom, Poste, Periode, Description
   Colonnes trouvees  : Nom, Prenom, Poste, Description

ERREUR : Process completed with exit code 1.
```

_Fichier genere automatiquement par `scripts/ci-statut.mjs` apres chaque run sur `dev`._
