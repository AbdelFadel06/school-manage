# CLAUDE.md — Projet de gestion scolaire PWA (Bénin)

> Ce fichier guide Claude Code sur ce projet. Le lire en entier avant toute tâche.
> Langue du projet : **français** (interface, messages, commentaires métier). Le code (noms de variables, fonctions, fichiers) est en **anglais**.

---

## 1. Description du projet

Application web progressive (PWA) de **gestion scolaire complète** destinée aux établissements privés et publics du **Bénin** (maternelle, primaire, secondaire).

Objectif : permettre à une école de 300 à 500 élèves d'**inscrire ses élèves, encaisser les frais de scolarité et produire les bulletins** sans papier ni Excel, **même sans connexion internet**.

### Plateforme, comptes et rôles
- **Plateforme partagée sur un seul domaine** (SaaS). Toutes les données portent le `schoolId` de leur école ; l'API filtre toujours par l'école active.
- **Le gestionnaire de la plateforme** (`isPlatformAdmin`) crée les écoles et le premier compte de chacune (Promoteur ou Directeur) depuis `/plateforme`. Son propre compte se crée avec `pnpm --filter @ecole/api platform:admin --email … --name "…"`.
- **Une personne = un compte** (e-mail ou téléphone), rattaché à une ou plusieurs écoles (`Membership`), avec un rôle par école. Plusieurs écoles → choix de l'école après connexion.
- **Rôles par école = intitulé + permissions cochées** (`SchoolRole`). Catalogue des permissions et rôles par défaut : `packages/shared/src/auth/permissions.ts`. Toute autorisation se vérifie **par permission** (`@RequirePermissions` côté API), jamais par nom de rôle.
- Rôles par défaut : Promoteur / Fondateur (verrouillé, tous les droits), Directeur, Censeur / Directeur des études, Surveillant général, Surveillant, Comptable / Intendant, Caissier (encaisse, n'annule pas), Secrétaire, Enseignant (ses classes). Professeur principal = affectation à une classe, pas un rôle.
- Règles : personne ne donne un droit qu'il n'a pas ; seul un Promoteur gère un Promoteur ; il reste toujours au moins un compte capable de gérer les rôles ; un compte partagé avec une autre école ne se réinitialise pas depuis une école.
- Comptes créés avec un **mot de passe provisoire** affiché une seule fois, à changer à la première connexion.
- **Support plateforme** (`/plateforme/ecoles/:id`) : modifier l'école (préfixe figé dès le premier matricule), suspendre / réactiver (personne ne se connecte, données conservées), ajouter, désactiver ou réinitialiser un responsable, créer et modifier les rôles de l'école. Aucune donnée d'élève n'y est affichée.
- **Journal d'audit** (`AuditLog`, lignes non modifiables par un trigger Postgres) : toute action sensible (connexions et échecs, comptes, rôles, écoles, mots de passe) est inscrite avec auteur, avant / après, IP et appareil. Une action du gestionnaire porte `byPlatform` et apparaît « Plateforme » dans le journal de l'école (`/parametres/journal`, permission `audit.view`) ; journal global : `/plateforme/journal`. Toute nouvelle action sensible doit appeler `audit()` dans la même transaction.
- **Tentatives de connexion limitées** : 5 échecs en 15 min bloquent l'identifiant, 20 bloquent l'adresse IP (`LOGIN_IP_MAX_FAILURES`), comptés depuis le journal d'audit (`apps/api/src/auth/login-throttle.ts`).
- **Parents** : téléphone + code SMS (module Communication), reliés à leurs enfants. **Élèves** : plus tard.

### Contraintes du contexte béninois (non négociables)
- **Hors ligne d'abord** : connexion instable et données mobiles chères. Toute saisie fonctionne sans réseau et se synchronise ensuite.
- **Téléphones Android d'entrée de gamme** : bundle léger, peu d'animations, pas de dépendances lourdes.
- **Mobile money** : MTN MoMo, Moov Money, Celtiis via un agrégateur (FedaPay ou KkiaPay).
- **Parents peu connectés** : notifications par **SMS** (et WhatsApp plus tard) ; connexion par numéro de téléphone + code OTP.
- **Système éducatif béninois** : classes CI → CM2, 6e → Terminale, séries (A1, A2, B, C, D, E, F, G1, G2, G3…), coefficients, examens CEP / BEPC / BAC, périodes en **trimestres ou semestres** (paramétrable).
- **Impression** : bulletins et reçus en A4, lisibles en noir et blanc.

---

## 2. Périmètre du MVP

Ne développer **que** ces modules tant que le MVP n'est pas terminé :

1. **Paramétrage** — établissement (nom, logo, adresse), année scolaire et périodes, classes, séries, matières, coefficients, utilisateurs et rôles.
2. **Élèves** — inscription / réinscription, fiche élève, matricule auto, import Excel/CSV, liste de classe imprimable.
3. **Notes et bulletins** — saisie interrogations / devoirs / compositions, calcul moyennes, rang, mention, bulletin PDF, verrouillage de période.
4. **Scolarité et paiements** — frais par classe (inscription, tranches, APE), paiement espèces avec reçu PDF numéroté, paiement mobile money, situation par élève, liste des impayés.
5. **Présences** — appel par classe (présent / absent / retard), récapitulatif par élève.
6. **Communication parents** — espace parent (OTP), SMS automatiques (absence, bulletin disponible, rappel d'impayé), SMS groupés.

**Hors MVP** (ne pas commencer sans demande explicite) : emplois du temps, paie, cantine, transport, bibliothèque, discipline détaillée, multi-établissements, export EducMaster, banque d'épreuves.

---

## 3. Stack technique

| Couche | Technologie |
|---|---|
| Langage | **TypeScript** partout (mode `strict`) |
| Monorepo | **pnpm workspaces** |
| Frontend | **React** + **Vite** + `vite-plugin-pwa` (Workbox) |
| Routage | React Router |
| État serveur | TanStack Query |
| Stockage local hors ligne | **IndexedDB via Dexie.js** |
| Formulaires / validation | React Hook Form + **Zod** (schémas partagés front/back) |
| Style | **Tailwind CSS** avec les tokens de la section 6 |
| Composants UI | **shadcn/ui** (Radix), copiés dans `packages/ui` et adaptés aux tokens de la section 6 : n'ajouter que les composants utilisés |
| Icônes | **Lucide** (`lucide-react`) |
| Backend | **Node.js + NestJS** |
| ORM | Prisma |
| Base de données | **PostgreSQL** |
| Files d'attente (PDF, SMS) | BullMQ + Redis |
| PDF | Génération côté serveur (bulletins, reçus) |
| Paiements | FedaPay ou KkiaPay (webhooks) |
| SMS | Fournisseur local via une interface `SmsProvider` interchangeable |
| Tests | **Vitest** (unitaires), Playwright (E2E) |

### Structure du dépôt
```
/apps
  /web        → PWA React (Vite)
  /api        → API NestJS
/packages
  /shared     → types, schémas Zod, règles métier pures (calcul des moyennes, rangs, échéanciers)
  /ui         → composants d'interface réutilisables
```

**Règle clé** : toute règle métier (moyennes, rangs, mentions, soldes) vit dans `packages/shared`, sous forme de **fonctions pures testées**, et est utilisée à la fois par le front (hors ligne) et par l'API (source de vérité).

### Commandes (à compléter quand elles existent)
```
pnpm install
pnpm dev            # lance web + api
pnpm test           # tests unitaires
pnpm typecheck      # tsc --noEmit sur tous les paquets
pnpm lint
pnpm exec playwright test   # E2E sur la base dédiée ecole_e2e (jamais la base de dev)
```
Après chaque modification : lancer `pnpm typecheck` et les tests concernés avant de considérer la tâche terminée.

---

## 4. Architecture hors ligne et synchronisation

- Les identifiants sont des **UUID v7 générés côté client** (création possible hors ligne).
- Chaque écriture locale va dans Dexie **et** dans une table `outbox` (file des modifications à envoyer).
- Un service de synchronisation envoie l'`outbox` dès que le réseau revient, puis récupère les changements serveur depuis le dernier `syncedAt`.
- Chaque enregistrement porte `updatedAt`, `version`, `deletedAt` (suppression logique, jamais physique).
- **Paiements** : chaque paiement a une **clé d'idempotence** ; le serveur ne l'enregistre jamais deux fois.
- **Notes** : refuser côté serveur toute modification sur une période **verrouillée** ; en cas de conflit, garder la version serveur et journaliser le conflit pour l'admin.
- Toute modification de notes ou de paiements est tracée dans un **journal d'audit** (qui, quand, ancienne valeur, nouvelle valeur).
- En place pour les élèves : `saveStudentLocally()` → `outbox` (Dexie, par école) → `POST /sync/push` (`SyncReceipt` : une modification n'est appliquée qu'une fois ; version dépassée → version serveur gardée + `SyncConflict` ; refus → fiche « À corriger » sur le téléphone). Lectures gardées dans `syncMeta` pour l'affichage hors ligne. Les pages utiles hors ligne sont préchargées.
- L'interface affiche en permanence l'état : `Hors ligne · 12 modifications en attente` / `Synchronisation…` / `Synchronisé`.

---

## 5. Règles métier

- Notes **sur 20**, à deux décimales maximum ; saisie acceptant la virgule et le point (`12,5` = `12.5`).
- Moyenne générale = Σ(moyenne matière × coefficient) / Σ(coefficients).
- La formule de moyenne par matière (interrogations, devoirs, composition) est **paramétrable par établissement**. Valeur par défaut à valider avec les écoles pilotes.
  - L'école saisit autant d'interrogations, de devoirs et de compositions qu'elle veut. Sa formule (ex. `(I + D + C) / 3`) utilise **`I`, `D`, `C` = moyennes des interrogations, des devoirs et des compositions** ; notes individuelles `I1…`, `D1…`, `C1…` pour les cas avancés ; fonctions `MOY`, `MIN`, `MAX`. Analysée par l'interpréteur de `packages/shared/src/grades/formula.ts` (jamais d'`eval`), résultat obligatoirement entre 0 et 20. Défaut provisoire : `(I + 2 * D) / 3`.
  - Formule par établissement, redéfinissable par niveau. Note manquante → moyenne non calculable (jamais 0 par défaut).
- **Décisions validées (notes et bulletins)** :
  - **Absent** à une évaluation = « Abs », pas de note : ignoré, la moyenne se calcule sur les autres notes du même type (jamais 0).
  - **Moyenne annuelle pondérée et paramétrable** par école : un poids par période (ex. `(T1 + T2 + 2×T3) / 4`) ; défaut : moyenne simple.
  - **Bulletin, par matière** : moyennes I / D / C, moyenne de la matière, coefficient, moyenne × coefficient, **rang par matière**, **appréciation** (proposée d'après la mention, modifiable par l'enseignant).
  - **Saisie des notes** (en place) : `/notes` puis `/notes/:classeId/:matiereId?periode=…`. Évaluations (`evaluation`) et notes (`grade`) passent par l'`outbox` ; le numéro I1, D2… est donné par le serveur. Saisie autorisée avec `grades.edit.all`, ou `grades.edit.assigned` pour l'enseignant de la matière (`ClassSubject.teacherId`), refusée sur une période verrouillée. Conflit : une note modifiée entre-temps par **une autre personne** est gardée (`SyncConflict`) ; les corrections successives de la même personne passent. Journal : création d'évaluation et toute modification d'une note déjà saisie (ancienne → nouvelle). `POST /sync/push` vérifie les droits **par modification**.
  - **Notes incomplètes** (en place) : une matière est « à compléter » dans une période si elle n'a aucune évaluation, une case vide (ni note ni « Abs ») ou un élève sans moyenne calculable (`sheetProgress()`, `packages/shared/src/grades/progress.ts`). Calculé à la demande (`GET /grades/progress`), sans notification stockée. L'enseignant voit ses matières, le professeur principal toutes les matières de sa classe (chiffres seulement, pas la grille), `grades.view.all` toute l'école. Affiché : badge par matière sur `/notes`, page `/notes/suivi`, bandeau sur le tableau de bord, avertissement avant le verrouillage d'une période. Relance SMS / WhatsApp avec le module Communication.
  - **QR code de vérification sur chaque bulletin** : à la génération, le serveur enregistre un **instantané figé** du bulletin (école, élève, classe, période, notes, moyennes, rangs, date de délivrance) sous un **jeton aléatoire non devinable** (≥ 128 bits). Le QR mène à une page publique `/verifier/:jeton` (sans connexion, `noindex`, nombre de consultations limité) qui affiche « Bulletin authentique », l'établissement qui l'a délivré et **le bulletin complet tel que délivré** (nom, prénoms, notes réelles) : un QR recopié sur un autre document montre l'autre élève et ses vraies notes. Un bulletin régénéré rend l'ancien « remplacé » ; l'école peut en annuler un. Jamais d'identifiant d'élève ni de matricule seul dans l'URL.
  - **Secondaire d'abord** : maternelle et primaire (évaluation par compétences) plus tard, après vérification de leurs règles.
- **Coefficients** : fixés par **niveau + série** (ex. toutes les Tle D), avec exception possible par classe.
- **Classes et matières** : cocher un cycle crée ses niveaux et préremplit matières et coefficients (catalogue `benin-catalog.ts`) ; au 2nd cycle, les séries se remplissent à la première classe de la série. Les classes appartiennent à une année (reprise de l'année précédente en un clic). Une classe avec élèves ou notes, ou une matière notée, ne se supprime pas.
- **Élèves** (minimum, à compléter au besoin) : nom (majuscules), prénoms, sexe, date et lieu de naissance obligatoires ; nationalité (Béninoise par défaut), NPI (10 chiffres, unique dans l'école), école d'origine, redoublant, note de santé facultatifs ; 1 à 3 contacts (lien, nom, téléphone), le premier reçoit les SMS ; un même numéro = un même parent pour les frères et sœurs. Santé et contacts : permission `students.contacts`.
- **Réinscription** : élèves de l'année précédente sans inscription dans l'année en cours ; décision Passe / Redouble ; classe proposée par `suggestNextClass()` (niveau suivant, même lettre ou série, sinon à choisir). Passe par l'`outbox` (entité `enrollment`), fonctionne hors ligne ; le matricule ne change pas.
- **Import Excel/CSV** (`/eleves/import`, permission `students.import`) : modèle `.xlsx` généré sur place ; lecture et contrôle de chaque ligne par `parseImportRows()` (`packages/shared/src/students/import.ts`) avec les mêmes règles que l'inscription ; lignes refusées non importées ; élève déjà inscrit (nom, prénoms, date de naissance) ignoré ; ancien numéro à 8 chiffres complété par `01`. Les lignes valides passent par l'`outbox`, dans l'ordre du fichier. Jeu d'essai : `e2e/fixtures/eleves-exemple.xlsx` (classes 6e A, 6e B, 5e A).
- **Photo d'élève** : carré de 320 px en **JPEG** ≤ 60 Ko (imprimable sur les bulletins PDF, contrairement au WebP), réduite sur le téléphone (`resizePhoto()`), envoyée par l'`outbox` (entité `studentPhoto`), stockée en base et servie par `GET /students/:id/photo` (session obligatoire, jamais d'adresse publique). Ne change pas la version de la fiche.
- **Matricule** : préfixe de l'école + numéro continu sur 6 chiffres (`CSB-000123`), attribué par le serveur (un élève inscrit hors ligne le reçoit à la synchronisation).
- **Rang** : ex aequo gérés (`1er`, `2e ex.`, `2e ex.`, `4e`).
- **Mentions** : seuils paramétrables par établissement.
- **Montants** : entiers en **FCFA** (XOF), jamais de décimales, jamais de `float`. Affichage : `150 000 FCFA`.
- **Année scolaire** : créer une année = **son libellé seulement** (rentrée en septembre 2026 → `2026-2027`). Rentrée, fin et dates des périodes sont **facultatives** (`null` en base) et complétées plus tard ; jamais de dates ni de répartition proposées d'office. La suivante n'existe qu'une fois l'année en cours **terminée** (date de fin passée) : en automatique (`School.yearMode`, défaut `AUTO`), elle s'ouvre à la date choisie (`School.yearOpenDay`, 1er août par défaut) pour les inscriptions et réinscriptions ; un bouton permet de l'ouvrir à la main avant. Côté API, obtenir l'année en cours par `AcademicYearService.currentId()`, qui la crée si besoin. Règles : `packages/shared/src/school-year/`.
- **Verrouillage d'une période** : seulement si elle a commencé **et** contient au moins une note (`periodStatus()`), vérifié aussi par l'API.
- **Dates** : fuseau `Africa/Porto-Novo`, affichage **et saisie** `JJ/MM/AAAA` (composant `DateField`, jamais `<input type="date">` seul : il suit la langue de l'appareil).
- **Téléphones** : format international `+229`, validé.
- Données d'élèves mineurs : respecter le Code du numérique béninois (protection des données personnelles), accès limité selon le rôle.

---

## 6. Design system

### 6.1 Palette « Confiance »

| Token | Hex | Usage |
|---|---|---|
| `primary` | `#1D4ED8` | Boutons principaux, liens, éléments actifs |
| `primary-hover` | `#1E40AF` | Survol / appui |
| `primary-soft` | `#DBEAFE` | Fonds d'éléments sélectionnés |
| `secondary` | `#0F766E` | Éléments secondaires, graphiques |
| `accent` | `#F59E0B` | Mises en avant ponctuelles (pas pour du texte sur fond blanc) |
| `background` | `#F8FAFC` | Fond de page |
| `surface` | `#FFFFFF` | Cartes, tableaux, modales |
| `border` | `#E2E8F0` | Bordures, séparateurs |
| `text` | `#0F172A` | Texte principal |
| `text-muted` | `#475569` | Texte secondaire |

**Couleurs de statut** (identiques sur tout le produit) :

| Statut | Texte | Fond | Exemples |
|---|---|---|---|
| `success` | `#15803D` | `#DCFCE7` | Payé, présent, admis |
| `warning` | `#B45309` | `#FEF3C7` | Paiement partiel, retard, rappel |
| `danger` | `#B91C1C` | `#FEE2E2` | Impayé, absent, note éliminatoire |
| `info` | `#1D4ED8` | `#DBEAFE` | Annonce, nouveau bulletin |

Règles :
- Déclarer toutes les couleurs comme **variables CSS** reprises dans `tailwind.config` ; jamais de hex en dur dans les composants.
- Prévoir le **mode sombre** via ces variables.
- Contraste texte ≥ **4,5:1** (écrans utilisés en plein soleil).
- Ne **jamais** transmettre une information par la couleur seule : toujours un libellé ou une icône (`Impayé`, pas seulement une pastille rouge).

### 6.2 Police

- **Inter** (variable, WOFF2, sous-ensemble latin), **auto-hébergée** dans `apps/web/public/fonts` et mise en cache par le service worker. Ne pas charger Google Fonts en ligne.
- Repli : `Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`.
- Chiffres (notes, montants, tableaux) : `font-variant-numeric: tabular-nums;`.

### 6.3 Tailles de texte

| Élément | Mobile | Desktop | Graisse | Interligne |
|---|---|---|---|---|
| Titre de page | 22 px | 28 px | 600 | 1,2 |
| Titre de section | 18 px | 20 px | 600 | 1,3 |
| Texte courant | 16 px | 15–16 px | 400 | 1,5 |
| Champs de saisie | **16 px min.** | 15 px | 400 | — |
| Tableaux | 14 px | 14 px | 400 | 1,4 |
| Libellés, aides | 13 px | 13 px | 500 | 1,4 |
| Chiffres clés (KPI) | 28 px | 32 px | 600 | 1,1 |
| Bulletin / reçu PDF | 10–11 pt | — | — | — |

Jamais en dessous de 12 px à l'écran.

### 6.4 Espacements, formes, icônes

- Échelle d'espacement : 4, 8, 12, 16, 24, 32, 48 px.
- Rayons : 8 px (boutons, champs), 12 px (cartes).
- Zones tactiles : **44 à 48 px minimum**.
- Ombres très légères ou aucune ; privilégier les bordures `border`.
- Icônes **Lucide**, style contour, 20 px dans les listes, 24 px dans la navigation, toujours accompagnées d'un libellé dans la navigation.
- Icônes de référence : élèves `GraduationCap`, notes `ClipboardList`, paiements `Wallet`, présences `CalendarCheck`, messages `MessageSquare`, bulletins `FileText`, tableau de bord `LayoutDashboard`, paramètres `Settings`.

---

## 7. Pages et mise en page

### 7.1 Gabarit général
- **Mobile** (< 768 px) : en-tête compact (nom de l'école + état de synchronisation) et **barre de navigation en bas** (4 à 5 entrées max, selon le rôle). Action principale en bouton flottant à portée du pouce.
- **Desktop** (≥ 1024 px) : **menu latéral** fixe à gauche (240 px), contenu centré, largeur max 1200 px.
- Recherche d'élève (nom ou matricule) accessible depuis toutes les pages administratives.
- États obligatoires sur chaque liste : chargement (squelettes), vide (message + action), erreur (message + « Réessayer »), hors ligne.

### 7.2 Pages du MVP

La colonne « Rôles » est indicative : l'accès réel dépend des permissions du rôle de chaque école (voir §1, Plateforme, comptes et rôles).

| Route | Page | Rôles |
|---|---|---|
| `/connexion` | Connexion (e-mail ou téléphone + mot de passe pour le personnel, téléphone + OTP pour les parents) | tous |
| `/mot-de-passe` | Remplacement du mot de passe provisoire / changement | tous |
| `/choisir-ecole` | Choix de l'école (personne rattachée à plusieurs écoles) | personnel |
| `/plateforme` | Écoles de la plateforme, création d'une école et de son responsable | gestionnaire plateforme |
| `/` | Tableau de bord : effectif, encaissé, reste à encaisser, absences du jour | admin, accountant |
| `/parametres/etablissement` | Infos de l'école, logo | admin |
| `/parametres/annee` | Année scolaire, périodes, verrouillage | admin |
| `/parametres/classes` | Classes, séries, matières, coefficients | admin |
| `/parametres/classes/:id` | Une classe : professeur principal, enseignants, exceptions de coefficient | `classes.manage` |
| `/parametres/classes/matieres/:levelId/:seriesId?` | Matières, coefficients et formule d'un niveau | `classes.manage` |
| `/parametres/utilisateurs` | Comptes du personnel | `users.manage` |
| `/parametres/roles` | Rôles et permissions de l'école | `roles.manage` |
| `/parametres/journal` | Journal des actions de l'école | `audit.view` |
| `/plateforme/ecoles/:id` | Fiche d'une école : responsables, rôles, suspension | gestionnaire plateforme |
| `/plateforme/journal` | Journal de la plateforme | gestionnaire plateforme |
| `/eleves` | Liste des élèves (filtre par classe, recherche) | admin, accountant |
| `/eleves/nouveau` | Inscription | admin |
| `/eleves/reinscription` | Réinscription des élèves de l'an dernier (par classe ou un par un) | `students.edit` |
| `/eleves/import` | Import Excel/CSV | admin |
| `/eleves/:id` | Fiche élève : identité, parents, notes, absences, paiements | admin, accountant |
| `/notes` | Choix classe / matière / évaluation | admin, teacher |
| `/notes/:classeId/:matiereId` | **Grille de saisie des notes** | admin, teacher |
| `/notes/suivi` | Suivi des notes incomplètes de la période | teacher, prof. principal, admin |
| `/bulletins` | Génération et impression par classe | admin |
| `/paiements` | Encaissement, historique, reçus | admin, accountant |
| `/paiements/impayes` | Liste des impayés + relance SMS | admin, accountant |
| `/presences` | Appel du jour par classe | admin, teacher |
| `/messages` | SMS groupés, historique | admin |
| `/parent` | Accueil parent : enfants, notes, bulletins, absences, solde, payer | parent |

---

## 8. Règles UX à respecter

- **Saisie des notes** : grille type tableur, une ligne par élève, `Entrée` passe à l'élève suivant, `inputmode="decimal"`, validation immédiate (0 à 20), enregistrement local automatique sans bouton « Enregistrer ».
- **Paiement** : écran de confirmation avant encaissement (montant en grand, élève, tranche) ; reçu disponible immédiatement, partageable sur WhatsApp.
- **Formulaires** : un seul bouton principal par écran ; messages d'erreur sous le champ, en clair.
- **Alignement** : les éléments côte à côte sont sur la même ligne, même hauteur, même quand un seul affiche une erreur.
- **Aides et exemples** : dans un bloc dépliable (`InfoDisclosure`), jamais en texte permanent.
- **Flèches et retour** : une ligne qui mène à une autre page porte une flèche (`ArrowRight`), jamais un chevron (réservé à ce qui se déplie). Bouton retour dans l'en-tête de toutes les pages sauf l'accueil (`BackButton`).
- **Étape terminée** : coche et fond vert, jamais de texte barré.
- **Textes** : français simple et direct (« Élève enregistré », pas « Opération effectuée avec succès »). Vocabulaire local : composition, interrogation, tranche, APE, scolarité.
- **i18n** : tous les textes d'interface dans des fichiers de traduction (`fr` par défaut), jamais en dur.
- **Performance** : bundle initial < 200 Ko gzip visé, chargement paresseux des pages, images en WebP, photos d'élèves redimensionnées avant envoi.
- **Accessibilité** : libellés sur tous les champs, focus visible, navigation au clavier sur desktop.

---

## 9. Conventions de code

- TypeScript `strict`, pas de `any` (utiliser `unknown` + validation Zod).
- Composants React fonctionnels, un composant par fichier, nommés en `PascalCase`.
- Fichiers et dossiers en `kebab-case`.
- Validation de toutes les entrées API avec les schémas Zod de `packages/shared`.
- Autorisations vérifiées **côté serveur** pour chaque route (rôle + établissement).
- Montants en `number` entier (FCFA) ; aucune opération sur des nombres à virgule pour l'argent.
- Tests obligatoires pour : calcul des moyennes, rangs, mentions, soldes et échéanciers, idempotence des paiements, synchronisation.
- Commits courts et descriptifs ; une fonctionnalité par branche.

## 10. Façon de travailler

- Avancer **module par module** dans l'ordre de la section 2.
- Avant une grosse modification, proposer un plan court.
- Ne pas ajouter de dépendance lourde sans justification (taille du bundle).
- En cas de doute sur une règle scolaire béninoise, **demander** plutôt que supposer.
