# Archive ALI — version beta

Site institutionnel (Astro) qui documente chaque promotion de l'African
Leadership Higher Institute : etudiants, equipe de direction, cours.

**Cette version beta tourne entierement sur des fixtures locales**
(`fixtures/`) qui imitent la structure du Google Drive qui sera utilise en
production. Aucune connexion a un vrai compte Google, aucun vrai SSO, et
aucune vraie donnee d'eleve dans ce repo.

> Site public sur GitHub Pages pour cette phase beta (decision explicite du
> porteur de projet : aucune donnee reelle a proteger a ce stade). L'auth
> "portail" ci-dessous est donc un simple placeholder d'UI, **pas une
> protection reelle** — voir la section Auth plus bas.

## Lancer le projet en local

```bash
npm install

# 1. Valider les fixtures (s'arrete net au premier probleme)
npm run dry-build

# 2. Demontrer que le dry-build bloque bien les 4 cas invalides prepares
npm run dry-build:demo

# 3. Lancer le site en dev
npm run dev
# -> http://localhost:4321/alhi-beta/   (mot de passe portail : ali2025beta)

# 4. Build de production (relance automatiquement le dry-build avant)
npm run build
npm run preview
```

## Arborescence du projet

```
fixtures/                  <- donnees de test, imitent le Drive (voir plus bas)
scripts/
  dry-build.mjs             <- validation, s'arrete au 1er probleme detecte
  copy-assets.mjs           <- copie photos/PDF des fixtures vers public/data/
src/
  lib/data.mjs               <- COUCHE D'ACCES AUX DONNEES (voir section dediee)
  lib/fake-auth.js            <- auth factice (mot de passe en dur)
  layouts/Layout.astro
  pages/
    index.astro               <- portail (login factice)
    home.astro                <- accueil : frise + entree section cours
    promo/[periode].astro      <- page promo d'une annee
    cours/index.astro          <- section cours + selecteur simple
.github/workflows/deploy.yml  <- CI : dry-build + build Astro + deploy Pages
```

## Fixtures : structure simulee

```
fixtures/
  2024-2025/
    sheet_etudiant.json       (colonnes: Nom, Prenom, Filiere, Description, ID)
    sheet_admin.json          (colonnes: Nom, Prenom, Poste, Periode, Description)
    cours/[Filiere]/[NomCours]/[Annee]/support.pdf
    cours/[Filiere]/[NomCours]/[Annee]/metadata.json   <- intitule + volumeHoraire
    photo/[Filiere]/photo_group.png
    photo/[Filiere]/[ID].jpg
  2023-2024/  ... (meme structure, promotion independante)
  invalid/    <- 4 jeux de fixtures cassees, un par cas d'erreur du dry-build
    doublon-id/
    photo-manquante/
    photo-groupe-manquante/
    pdf-manquant/
```

Les fichiers sont en `.json` plutot qu'en `.xlsx`/`.csv` pour la beta
(plus simple a lire/ecrire a la main sans dependance supplementaire) — le
format exact importe peu puisque toute la lecture passe par une seule
fonction (voir plus bas), qui sera remplacee par les vrais appels Sheets/Drive.

### Decision documentee : metadata des cours

Le brief ne precise pas ou stocker `intitule` et `volumeHoraire` d'un cours
(ces infos ne sont pas dans l'arborescence de dossiers elle-meme). Pour la
beta, chaque dossier `[Annee]/` contient un `metadata.json` a cote du
`support.pdf`. A brancher sur l'API reelle, ces deux champs viendront sans
doute d'un onglet Google Sheet dedie aux cours plutot que d'un fichier par
dossier — a confirmer avec l'equipe ALI quand le Sheet reel existera.

## Google Drive : synchronisation de l'archive

Le site peut lire ses donnees depuis Google Drive. **Principe** : avant le
build, `scripts/sync-drive.mjs` telecharge l'archive Drive dans `.drive-data/`
avec **exactement la meme structure que `fixtures/`**. Le reste du projet ne
change pas : `src/lib/data.mjs` lit toujours des fichiers locaux (il accepte
deja `ARCHIVE_DATA_ROOT`), `dry-build` valide les donnees telechargees avec
les memes regles (doublon d'ID, photo ou PDF manquant : le build s'arrete), et
`copy-assets` copie photos et PDF. Toute la logique Drive est dans un seul
fichier ; **aucune page n'a besoin de savoir d'ou viennent les donnees.**

### Structure attendue sur Drive

Un dossier racine partage avec le compte de service, qui contient **un dossier
par promotion** (nom du type `2025-2026` ; les autres dossiers sont ignores) :

```
<dossier racine>/2025-2026/
    sheet_etudiant      Excel (.xlsx) OU Google Sheet - colonnes : Nom, Prenom, Filiere, Description, ID
    sheet_admin         Excel (.xlsx) OU Google Sheet - colonnes : Nom, Prenom, Poste, Periode, Description
    photo/<Filiere>/<ID>.jpg      une photo par etudiant
    photo/<Filiere>/photo_group.png
    cours/<Filiere>/<Cours>/<annee>/support.pdf
    cours/<Filiere>/<Cours>/<annee>/metadata.json     {"intitule": "...", "volumeHoraire": 36}
```

Les en-tetes de colonnes sont compares sans tenir compte des accents ni de la
casse (`Prénom` = `prenom`). Les lignes vides sont ignorees.

### Mise en place (une seule fois)

1. Sur <https://console.cloud.google.com/> : creer un projet, puis
   **APIs et services > Bibliotheque > Google Drive API > Activer**.
2. **IAM et administration > Comptes de service > Creer un compte de service**
   (aucun role a lui donner). Ouvrir le compte > onglet **Cles > Ajouter une
   cle > JSON** : un fichier `.json` est telecharge. **Ne jamais le committer.**
3. Dans Drive, **partager le dossier racine** avec l'adresse e-mail du compte
   de service (`...@...iam.gserviceaccount.com`), en **Lecteur**.
4. Dans le depot GitHub : **Settings > Secrets and variables > Actions** :
   - *Secret* `GOOGLE_SERVICE_ACCOUNT_JSON` = le contenu COMPLET du fichier JSON ;
   - *Variable* `DRIVE_ROOT_FOLDER_ID` = l'id du dossier racine (la fin de son
     URL Drive, apres `/folders/`). Le dossier de test s'appelle `ALI_Archive_Test`.

Sans ces deux reglages, la CI utilise les fixtures locales, comme avant.

### Commandes

```bash
# Verifier la connexion : liste ce que le script voit sur Drive (rien n'est telecharge)
GOOGLE_SERVICE_ACCOUNT_FILE=cle.json DRIVE_ROOT_FOLDER_ID=<id> npm run check-drive
#   PowerShell : $env:GOOGLE_SERVICE_ACCOUNT_FILE="cle.json"; $env:DRIVE_ROOT_FOLDER_ID="<id>"; npm run check-drive

npm run sync-drive     # telecharge dans .drive-data/
npm run build:drive    # synchronise, valide (dry-build) puis construit le site
npm run test:drive     # teste le connecteur hors ligne, avec un faux serveur Drive
```

Les messages d'erreur disent quoi corriger (dossier non partage, colonne
manquante, cle invalide...). Si la synchro echoue, l'ancien `.drive-data/` est
conserve tel quel.

> **Attention : confidentialite.** Le site est deploye sur GitHub Pages
> **public**, et le mot de passe du portail est factice. Ne connecter Drive
> qu'a des **donnees fictives** tant que l'hebergement prive et le SSO ne sont
> pas en place.

## Auth : factice pour la beta, SSO reel plus tard

- **Beta (actuel)** : mot de passe unique en dur (`ali2025beta`, voir
  `src/lib/fake-auth.js` et `src/pages/index.astro`), verifie cote client,
  flag stocke en `sessionStorage`. Aucune securite reelle — le site est
  public sur GitHub Pages pour cette phase, ce mecanisme sert uniquement a
  materialiser le parcours "portail -> home".
- **Production (a faire)** : SSO Google Workspace for Education
  (`@africaleadershipinstitute.net`), active en toute derniere etape du
  projet reel (activation admin en attente). A ce moment-la, il faudra
  aussi passer le site en prive (Google Workspace ne suffit pas a lui
  seul a empecher l'acces a une page GitHub Pages publique — voir avec
  l'hebergement final choisi pour la prod).

## CI / Deploiement

Le workflow `.github/workflows/deploy.yml` se declenche sur push vers
`main` ou `dev` :
1. `npm run test:drive` (teste le connecteur Drive hors ligne)
2. Synchronisation depuis Google Drive **si** le secret
   `GOOGLE_SERVICE_ACCOUNT_JSON` et la variable `DRIVE_ROOT_FOLDER_ID` sont
   definis (sinon : fixtures locales)
3. `npm run dry-build` (bloque le build si les donnees sont invalides)
4. `npm run dry-build:demo` (verifie que les 4 cas casses sont bien
   detectes)
5. Copie des assets, build Astro, deploiement sur GitHub Pages

## Ce qui reste hors scope de cette beta (rappel)

- Mise en service de la synchro Google Drive avec de vraies donnees (le connecteur est pret
  et teste hors ligne ; il manque la cle de compte de service, voir plus haut)
- Vrai SSO Google Workspace (activation admin en attente)
- Design final de la frise/section cours (Figma en cours, separement)
