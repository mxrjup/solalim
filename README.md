# Solalim

Plateforme web de Solalim (Groupe ISIA et CIVAM, chaire REINE). Projet de fin d'études (PFE) à Polytech Montpellier. Date du MVP : 12 février 2027.

## Structure du dépôt

| Dossier | Contenu |
| --- | --- |
| `front/` | Vue 3, TypeScript, Vite, SSR avec un serveur Express (`server.js`), Pinia, axios |
| `back/` | NestJS 11, Prisma 7, PostgreSQL 18, MinIO (images) |
| `nginx/` | Configuration nginx (dev et prod) |
| `docker-compose.dev.yml` | Environnement de développement |
| `docker-compose.yml` | Environnement de production |
| `.github/` | CI, release, templates, Dependabot, CODEOWNERS |
| `CLAUDE.md`, `.claude/` | Consignes pour Claude Code |

## Lancer l'application (développement)

Prérequis : Docker avec Docker Compose, `make`.

```bash
cp .env.example .env      # optionnel : le fichier dev a des valeurs par défaut
make dev
```

Ouvrir http://localhost. Arrêter : `make stop-dev`.

Sans Docker : `make dev-db` lance seulement PostgreSQL et MinIO. Puis `cd back && npm ci && npx prisma migrate dev && npm run start:dev`, et `cd front && npm ci && npm run dev`.

Versions de Node : `front/.nvmrc` (22) et `back/.nvmrc` (24).

## Variables d'environnement

Voir `.env.example`. Copier ce fichier en `.env` à la racine. Ne jamais committer `.env`.

## Commandes de contrôle

```bash
# front
cd front && npm ci && npx eslint . && npm run type-check && npm run build

# back
cd back && npm ci && npx prisma generate && npx eslint "{src,apps,libs,test}/**/*.ts" && npm run build
```

La CI (`.github/workflows/ci.yml`) lance ces commandes à chaque PR. Les tests unitaires ne sont pas encore dans la CI : ils sont cassés (voir les issues `tech-debt`).

## Base de données et migrations

- Le schéma est dans `back/prisma/schema.prisma`. Les migrations sont dans `back/prisma/migrations/` et sont versionnées.
- Si vous changez le schéma : `cd back && npx prisma migrate dev --name <sujet>`. Committez le dossier de migration créé, dans la même PR.
- Ne modifiez jamais une migration déjà fusionnée. Créez-en une nouvelle.
- La CI applique les migrations sur une base vide et échoue si le schéma et les migrations ne correspondent pas.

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

1. Ouvrir une PR `release: vX.Y.Z` de `development` vers `main`.
2. La fusionner avec un **merge commit** (pas de squash : les deux branches gardent le même historique).
3. Poser et pousser le tag sur `main` : `git tag vX.Y.Z origin/main && git push origin vX.Y.Z`.
4. Le workflow `release.yml` crée la release GitHub. Il échoue si le commit tagué n'est pas dans `main`.

### Hotfix

Une branche `fix/<sujet>` part de `main` et va vers `main` par PR. Ensuite, `main` revient dans `development` par une PR. Un seul hotfix à la fois.

## Accessibilité et éco-conception

Le client suit le RGAA et mesure avec NumEcoDiag. Chaque page touchée doit rester conforme.

## Sécurité

Voir `SECURITY.md`.
