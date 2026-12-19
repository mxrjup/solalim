# Solalim

Plateforme web de Solalim (Groupe ISIA et CIVAM, chaire REINE). Projet de fin d'études (PFE) à Polytech Montpellier. Date du MVP : 12 février 2027.

## Structure du dépôt

| Dossier | Contenu |
| --- | --- |
| `front/` | Vue 3, TypeScript, Vite (SPA servie en statique par nginx), Pinia, axios |
| `back/` | NestJS 11, Prisma 7, PostgreSQL 18, MinIO (images) |
| `nginx/` | Configuration nginx (dev et prod) |
| `docker/minio/` | Image MinIO construite depuis les sources (ADR 0004) |
| `docker-compose.dev.yml` | Environnement de développement |
| `docker-compose.yml` | Environnement de production |
| `.github/` | CI, release, templates, Dependabot, CODEOWNERS |
| `CLAUDE.md`, `.claude/`, `docs/` | Consignes pour Claude Code (voir `docs/claude-code.md`), décisions d'architecture (`docs/adr/`), audit (`docs/audit-2026-12.md`) |

## Lancer l'application (développement)

Prérequis : Docker avec Docker Compose, `make`.

```bash
cp .env.example .env      # obligatoire : Docker Compose et le back lisent ce fichier
make dev
```

Ouvrir http://localhost. Arrêter : `make stop-dev`. Le premier lancement construit l'image MinIO (quelques minutes). Si votre volume MinIO vient de l'ancienne image `minio/minio`, changez son propriétaire une fois (commande dans l'ADR 0004).

Back hors Docker : `make dev-db` lance seulement PostgreSQL et MinIO. Puis `cd back && npm ci && npx prisma migrate deploy && npm run start:dev`. Ce mode sert au back seul (tests, `curl` sur http://localhost:3001). Le front a besoin de nginx (`/api`, `/image`) : pour lui, utilisez `make dev`, qui lance aussi le back dans Docker.

Versions de Node : `front/.nvmrc` (22) et `back/.nvmrc` (24).

## Variables d'environnement

Voir `.env.example` : il liste toutes les variables. Copier ce fichier en `.env` à la racine et changer les mots de passe. Ne jamais committer `.env`. Le back refuse de démarrer si une variable manque.

## Commandes de contrôle

```bash
# front
cd front && npm ci && npx eslint . && npm run type-check && npx vitest run && npm run build

# back
cd back && npm ci && npx prisma generate && npx eslint "{src,apps,libs,test}/**/*.ts" && npm test && npm run build
```

La CI (`.github/workflows/ci.yml`) lance ces commandes à chaque PR, tests unitaires compris. Elle vérifie aussi le titre de la PR avec commitlint (`cd front && echo "feat: …" | npx commitlint` pour tester en local).

## Base de données et migrations

- Le schéma est dans `back/prisma/schema.prisma`. Les migrations sont dans `back/prisma/migrations/` et sont versionnées.
- Si vous changez le schéma : `cd back && npx prisma migrate dev --name <sujet>`. Committez le dossier de migration créé, dans la même PR.
- Ne modifiez jamais une migration déjà fusionnée. Créez-en une nouvelle.
- La CI applique les migrations sur une base vide et échoue si le schéma et les migrations ne correspondent pas.
- Communes de France : après les migrations et `npm run build`, `cd back && npm run import-communes` charge les communes (paquet `@etalab/decoupage-administratif`). Les positions viennent de `geo.api.gouv.fr` si le serveur a Internet, sinon elles restent vides. On peut le relancer sans créer de doublon. Une commune qui disparaît du paquet (fusion) n'est pas retirée de la table : un réseau peut la citer. Sur le serveur : `docker compose exec solalim-back npm run import-communes`.
- Premier admin national : `cd back && npm run create-admin -- --email nom@exemple.fr` (après `npm run build`). La commande affiche un mot de passe temporaire, une seule fois, valable 7 jours. Sur le serveur : `docker compose exec solalim-back npm run create-admin -- --email nom@exemple.fr`.
- Jeu d'essai (développement seulement, refusé si `NODE_ENV=production`) : mettre `SEED_PASSWORD` dans `.env` (12 caractères au moins), puis `cd back && npm run seed` (après les migrations, `npm run build` et `npm run import-communes`). Il crée 3 régions ouvertes, 1 admin national, 3 admins régionaux, 20 référents et 25 réseaux fictifs dans de vraies communes. On peut le relancer sans doublon (il remet le mot de passe des comptes d'essai à `SEED_PASSWORD`). Les noms sont dans `back/src/seed/seed-data.ts`. Avec Docker : `docker compose -f docker-compose.dev.yml exec solalim-back npm run seed`.

## Sauvegarde et restauration

- `make backup` : copie la base (`pg_dump`) et les images MinIO dans `backups/` (ignoré par git), avec la date dans le nom. Les conteneurs doivent tourner.
- `make restore DB=backups/db-<date>.dump MINIO=backups/minio-<date>.tar` : arrête le back, remet la base en une transaction, remet les images, puis relance MinIO et le back. Les données actuelles de la base sont remplacées.
- `make deploy REF=v1.0.0` : sauvegarde si la pile tourne, passe à la version, reconstruit, relance et vérifie `/api/health` (liste de contrôle : `docs/recette.md`).
- En développement, ajoutez `COMPOSE="docker compose -f docker-compose.dev.yml"`.
- Gardez une copie des sauvegardes hors du serveur.
- Restaurez une sauvegarde faite au même niveau de migration. Une table créée après la sauvegarde reste en place.
- Si la restauration de la base échoue, la base ne change pas et le back reste arrêté : corrigez la cause, puis relancez la commande. Si seule l'étape MinIO échoue, la base est déjà restaurée : relancez la commande avant de rouvrir le site.
- Une sauvegarde ratée laisse seulement un fichier `.tmp`, jamais un faux `.dump` ou `.tar`. Les fichiers de `backups/` sont lisibles par leur seul propriétaire.

## Flux de travail Git

Deux branches longues :

- `development` : branche par défaut. Elle reçoit tout le travail.
- `main` : elle reçoit seulement les versions livrées.

Règles :

1. Créer une branche depuis `development` : `feat/<sujet>`, `fix/<sujet>`, `chore/<sujet>`, `docs/<sujet>`.
2. Ouvrir une PR vers `development`. Une PR = un sujet.
3. Titre de la PR en Conventional Commits, sans scope : `feat: ...`, `fix: ...`, `tech: ...`. Types permis : `feat`, `fix`, `tech`, `refactor`, `improvement`, `chore`, `docs`, `style`, `test`, `revert`.
4. La CI doit être verte. Une autre personne relit la PR (Marius relit Wassim, Wassim relit Marius).
5. Fusion en **squash**.

### Release

1. Ouvrir une PR `chore: release vX.Y.Z` de `development` vers `main`.
2. La fusionner avec un **merge commit** (pas de squash : les deux branches gardent le même historique).
3. Poser et pousser le tag sur `main` : `git tag vX.Y.Z origin/main && git push origin vX.Y.Z`.
4. Le workflow `release.yml` crée la release GitHub. Il échoue si le commit tagué n'est pas dans `main`.

### Hotfix

Une branche `fix/<sujet>` part de `main` et va vers `main` par PR. Ensuite, `main` revient dans `development` par une PR. Un seul hotfix à la fois.

## Accessibilité et éco-conception

Le client suit le RGAA et mesure avec NumEcoDiag. Chaque page touchée doit rester conforme.

## Sécurité

Voir `SECURITY.md`.
