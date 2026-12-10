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

# Hooks Claude Code (`.claude/hooks/`, déclarés dans `.claude/settings.json`)
- Après chaque `Edit`/`Write` : `lint-changed.mjs` lance eslint sur le seul fichier modifié (front ou back). Pas de `--fix`. Si eslint échoue, corriger tout de suite.
- Avant `gh pr create` :
  - `pr-tests.mjs` lance `vitest` (si `front/` change) et `jest` (si `back/` change). Si un test échoue, la PR est bloquée. Ne jamais ignorer ni supprimer un test pour passer.
  - `pr-review.mjs` lance un agent séparé (`claude -p`) qui utilise le skill `code-review`. S'il trouve un problème bloquant (verdict PROBLEMES ou section « Bloquant » non vide), la PR est bloquée une fois avec le rapport. Corriger puis relancer. Le même commit n'est relu qu'une fois.
- Avant chaque `Edit`/`Write` : `protect-files.mjs` bloque `.env*` (sauf `.env.example`), `.git/`, `package-lock.json`, `back/generated/` et les migrations Prisma déjà fusionnées.
- Avant chaque commande Bash : `guard-bash.mjs` bloque `rm -rf` large, `git push` vers `main` ou `development`, push forcé, `--no-verify`, `git reset --hard`, `git clean -f`, `prisma migrate reset`, `docker compose down -v`, `DROP`/`TRUNCATE`.
- Après une modification de `schema.prisma` : `prisma-reminder.mjs` rappelle de créer la migration dans la même PR.
- Au démarrage : `session-context.mjs` donne la branche, les derniers commits, l'état de `node_modules` et l'identité git. Après un compactage, il redonne les sections « Commandes de contrôle », « Flux Git » et « Règles » de ce fichier.
- Il faut avoir lancé `npm ci` dans `front/` et `back/`. Sinon les tests bloquent la PR.
- Tests des hooks : `node --test .claude/hooks/hooks.test.mjs`. À relancer après un changement dans `.claude/hooks/`. Les gardes sont un filet contre les erreurs, pas une barrière : une commande écrite pour les contourner peut passer.
- Les écritures par Bash (`echo >> .env`) ne passent pas par `protect-files.mjs`.
- La revue coûte des jetons (plafond de 3 $ par revue). Si `claude` n'est pas connecté, la revue est ignorée et la PR n'est pas bloquée.

# Subagents de revue (`.claude/agents/`)
- `code-reviewer`, `security-auditor`, `accessibility-tester` : venus de VoltAgent/awesome-claude-code-subagents (licence MIT, voir `.claude/agents/NOTICE.md`). Ils lisent le code et ne le modifient pas. Les lancer avec : « utilise le subagent security-auditor sur les changements de la branche ».
- `accessibility-tester` parle de WCAG. Le projet suit le RGAA : citer le critère RGAA dans le rapport. `security-auditor` est écrit pour des audits larges (SOC 2, ISO) : lui demander de se limiter au code de la branche.
- Ne pas changer ces fichiers sans relire le prompt. Ils sont du texte de tiers.
