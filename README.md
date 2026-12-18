# École — gestion scolaire hors ligne (Bénin)

Application web progressive (PWA) pour les écoles du Bénin, de la maternelle au secondaire. Une école de 300 à 500 élèves peut y inscrire ses élèves, encaisser la scolarité et produire les bulletins, **même sans connexion** : les saisies sont gardées sur le téléphone, puis envoyées au retour du réseau.

Plateforme partagée (SaaS) : un gestionnaire crée les écoles. Chaque école définit ses rôles en cochant des permissions.

## État d'avancement

| Module                                                                                   | État    |
| ---------------------------------------------------------------------------------------- | ------- |
| Plateforme : écoles, comptes, rôles et permissions, journal d'audit                      | ✅      |
| Paramétrage : établissement, année scolaire et périodes, classes, matières, coefficients | ✅      |
| Élèves : inscription hors ligne, matricule, liste imprimable, fiche, réinscription       | ✅      |
| Élèves : import Excel/CSV                                                                | ✅      |
| Élèves : photo                                                                           | ✅      |
| Notes : saisie hors ligne, moyennes par matière                                          | ✅      |
| Notes : suivi et alertes des notes incomplètes                                           | ✅      |
| Notes : classement, bulletins PDF avec QR de vérification                                | à faire |
| Scolarité et paiements (espèces, mobile money)                                           | à faire |
| Présences                                                                                | à faire |
| Communication parents (SMS, espace parent)                                               | à faire |

## Stack

- **Monorepo** pnpm, TypeScript strict
- **`apps/web`** : React, Vite, PWA (Workbox), React Router, TanStack Query, Dexie (IndexedDB), React Hook Form + Zod, Tailwind CSS, shadcn/ui, i18next
- **`apps/api`** : NestJS, Prisma, PostgreSQL, Redis / BullMQ
- **`packages/shared`** : schémas Zod et règles métier pures et testées (moyennes, rangs, mentions, années scolaires, classe suivante…), utilisés par le web et l'API
- **`packages/ui`** : composants d'interface
- **Tests** : Vitest (unitaires), Playwright (bout en bout, sur téléphone simulé)

## Démarrer

Prérequis : Node 22 ou plus, pnpm 10, Docker.

```bash
pnpm install
pnpm db:up                                  # PostgreSQL (port 5434) et Redis
cp .env.example apps/api/.env               # puis changer JWT_SECRET
cd apps/api && npx prisma migrate deploy && cd ../..

# Compte du gestionnaire de la plateforme (mot de passe provisoire affiché)
pnpm --filter @ecole/api platform:admin --email vous@exemple.bj --name "Votre Nom"

pnpm dev                                    # web : http://localhost:5173 · API : http://localhost:3000
```

Connectez-vous avec ce compte, puis créez une école et son premier responsable depuis `/plateforme`.

## Commandes

| Commande                    | Rôle                                       |
| --------------------------- | ------------------------------------------ |
| `pnpm dev`                  | Lance le web et l'API                      |
| `pnpm test`                 | Tests unitaires                            |
| `pnpm typecheck`            | Vérification des types de tous les paquets |
| `pnpm lint` / `pnpm format` | ESLint / Prettier                          |
| `pnpm exec playwright test` | Tests de bout en bout                      |

Les tests de bout en bout utilisent une base dédiée, `ecole_e2e`, jamais la base de développement. Créez-la une fois :

```bash
docker compose exec postgres createdb -U ecole ecole_e2e
```

## Structure

```
apps/
  web/        PWA React
  api/        API NestJS (schéma et migrations Prisma dans prisma/)
packages/
  shared/     types, schémas Zod, règles métier
  ui/         composants d'interface
e2e/          tests Playwright
```

## Conventions

Les règles du projet sont décrites dans [`CLAUDE.md`](CLAUDE.md) : périmètre du MVP, règles métier béninoises, design system, règles d'interface, synchronisation hors ligne. En résumé :

- interface et textes métier en français, code en anglais ;
- montants en FCFA entiers, dates au format JJ/MM/AAAA ;
- autorisations vérifiées côté serveur, par permission ;
- toute action sensible est inscrite au journal d'audit.
