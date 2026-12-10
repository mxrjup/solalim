# Solalim

Plateforme web Solalim (PFE Polytech Montpellier, client Groupe ISIA / CIVAM). MVP le 12 février 2027.
Langue de l'équipe : français. Écrire les messages aux humains en français simple et court.

# Architecture
- `front/` : Vue 3 + TypeScript + Vite, SSR avec un serveur Express (`server.js`), Pinia, axios. Modules par fonction dans `src/modules/<nom>/`.
- `back/` : NestJS 11 + Prisma 7 + PostgreSQL 18. Images dans MinIO. Le client Prisma est généré dans `back/generated/prisma` (non versionné).
- `nginx/` devant. `docker-compose.dev.yml` (dev, `make dev`) et `docker-compose.yml` (prod).

# Commandes de contrôle (à lancer avant de dire « fini »)
- front : `cd front && npx eslint . && npm run type-check && npx vitest run && npm run build`
- back : `cd back && npx prisma generate && npx eslint "{src,apps,libs,test}/**/*.ts" && npx jest && npm run build`
- Ne pas utiliser `npm run lint` : il a `--fix` et modifie les fichiers.

# Flux Git
- Ne jamais pousser sur `main` ni sur `development`. Branche `feat/...`, `fix/...`, `chore/...`, puis PR vers `development`, fusion en squash.
- Titre de PR et de commit : Conventional Commits **sans scope**. Types : feat, fix, tech, refactor, improvement, chore, docs, style, test, revert (règle commitlint de `front/`).
- Une release = PR `development` → `main` en merge commit, puis tag `vX.Y.Z` sur `main`.

# Règles
- Tous les commits et toutes les PR sont faits sous le nom GitHub de la personne qui lance Claude, jamais sous un compte « Claude ». Avant de committer, vérifier `git config user.name` et `git config user.email`. Ne pas ajouter de ligne `Co-Authored-By: Claude`.
- Si `back/prisma/schema.prisma` change : créer la migration dans la même PR (`npx prisma migrate dev --name <sujet>`). Ne jamais modifier une migration déjà fusionnée.
- Aucun secret dans le dépôt. Lire `.env.example`, jamais `.env`.
- Une page touchée doit rester conforme au RGAA.
- Node : front = 22, back = 24 (voir `.nvmrc` de chaque dossier).

# Plugins Claude Code
- Plugins du projet : `ponytail` (code minimal) et `agent-skills` (cycle spec → plan → build → review → ship, d'Addy Osmani). Ils sont déclarés dans `.claude/settings.json`.
- Installation, une seule fois par clone : ouvrir `claude`, accepter la confiance du dossier, puis lancer `make claude-plugins` dans un terminal. Ensuite `/reload-plugins`.
- `graphify` (graphe de code) n'est pas un plugin : c'est un outil Python officiel (Graphify-Labs/graphify). Une fois par machine : `make graphify` (il faut `uv`). Il installe un skill dans `~/.claude`, sans hook. Dans `claude`, lancer `/graphify .` pour créer le graphe, qui va dans `graphify-out/` (ignoré par git).
- Ces plugins viennent de dépôts tiers et peuvent lancer du code. Ne pas changer leur version sans relire. Mise à jour automatique : désactivée.

# Pièges connus
- L'authentification n'existe pas encore. Les formulaires login et register font un `console.log`. Aucune route n'est protégée.
- L'URL des images est écrite en dur (`http://localhost/image`). Ne pas copier ce motif.
- Les DTO du back n'ont pas de validation. En ajouter dans le nouveau code (`class-validator` est déjà installé).
- Les tests unitaires du back ne chargent pas le vrai paquet `minio` (une de ses dépendances est un module ESM) : il est remplacé par `back/test/mocks/minio.ts`.
- Failles npm : `overrides` dans `back/package.json` et `front/package.json`. Ne pas les retirer sans lancer `npm audit`. Reste `stream-json` via `minio` (non utilisé par minio, voir PR).
- `docker-compose.dev.yml` lance `prisma migrate dev` au démarrage du back.
