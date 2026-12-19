# Solalim

Plateforme web Solalim (PFE Polytech Montpellier, client Groupe ISIA / CIVAM). MVP le 12 février 2027.
Écrire aux humains en français simple et court. Structure, lancement et flux Git complets : `README.md`. Plugins, hooks et subagents : `docs/claude-code.md`.

# Commandes de contrôle (à lancer avant de dire « fini »)
- front (Node 22) : `cd front && npx eslint . && npm run type-check && npx vitest run && npm run build`
- back (Node 24) : `cd back && npx prisma generate && npx eslint "{src,apps,libs,test}/**/*.ts" && npm test && npm run build`
- Un seul fichier de test : `cd front && npx vitest run <fichier>` ou `cd back && npm test -- <fichier>`.
- Ne pas utiliser `npm run lint` : il a `--fix` et modifie les fichiers.

# Git
- Branche `feat/…`, `fix/…` ou `chore/…` depuis `development`. PR vers `development`, fusion en squash. Pour une release : skill `release`.
- Titre de PR et de commit : Conventional Commits **sans scope** (`feat: …`). Types : feat, fix, tech, refactor, improvement, chore, docs, style, test, revert.
- Session cloud : si la session donne une branche (`claude/project-thread-…`), pousser là. Sinon, si le proxy refuse `feat/…`, utiliser `claude/<type>-<sujet>` (D.10 n°1). Le titre de la PR garde le format Conventional Commits.
- Commits et PR sous le nom GitHub de la personne qui lance Claude, jamais sous un compte « Claude ». Avant de committer, vérifier `git config user.name` et `git config user.email`. Pas de ligne `Co-Authored-By`.

# Règles
- Aucun secret dans le dépôt. `.env.example` sert de modèle.
- Travail autonome (routines) : suivre `docs/plan/protocole-agents.md`.
- Un agent (cloud ou local) ne pose jamais le label `humain:ok` et n'élargit jamais ses propres droits (permissions, autoMode).
- Job CI `garde-fous` (`scripts/garde-fous.mjs`) : rouge si la PR change `.github/`, `.claude/`, `scripts/`, une config ESLint, TypeScript, Vitest, Jest ou commitlint, supprime un test, ou ajoute `.skip`, `.only`, `eslint-disable`, `@ts-ignore`. Il passe au vert quand un humain pose `humain:ok` à la main, après le dernier push.
- Si un hook bloque une action, lire son message et corriger la cause. Ne pas le contourner.
- Après un changement dans `.claude/hooks/` : `node --test .claude/hooks/hooks.test.mjs` (la CI ne le lance pas).
- Subagent `security-auditor` : lui demander de se limiter au code de la branche (il est écrit pour des audits larges).

# Pièges
- Toute route du back est fermée par défaut (garde de session global, ADR 0005) : une route sans session porte `@Public()` (`auth/public.decorator.ts`). Les écritures (POST, PUT, PATCH, DELETE) doivent envoyer `Origin: <APP_ORIGIN>`, sinon 403. Une route d'écriture doit aussi porter `@Public()`, `@AllowPasswordChange()` ou `@ChecksRights()` (le service appelle `PermissionService`), sinon 403 (`write-rights.guard.ts`). Droits des réseaux (T16, T22) et des comptes (T17) faits. Les réseaux cachés ou inactifs hors périmètre répondent 404 (`PermissionService.networkScope`).
- Toute la config passe par `.env` (modèle : `.env.example`). Le back valide chaque variable au démarrage (`back/src/config/env.ts`) : une variable ajoutée va dans `env.ts`, `.env.example` et les deux fichiers compose (sauf `SEED_PASSWORD` : compose de développement seulement, ADR 0005).
- Entrées de l'API : DTO en classe avec `class-validator` (`ValidationPipe` global, `whitelist` + `forbidNonWhitelisted`, dans `app.setup.ts`). Images : type vérifié par signature (`minio/image-type.ts`), 5 Mo au plus.
- Les images sont stockées par clé (`Network.imageKey`). L'URL publique vient de `MINIO_PUBLIC_URL`. Pas d'URL en dur.
- Le front est une SPA Vite (pas de SSR) : la base de l'API vient de `VITE_API_BASE_URL`, lue au build.
- NestJS 12 est en ESM : le back se teste avec `npm test` (Node 24 et `--experimental-vm-modules`). `npx jest` seul échoue.
- Parité (P00) : avant la release v1.0.0, toute route back de parité porte `@Parity()` (`config/parity.guard.ts`, 404 drapeau éteint) et toute page front `meta: { parity: true }` ; un lien utilise `parityEnabled` (`config/features.ts`). Drapeaux : `FEATURE_PARITE`, `VITE_FEATURE_PARITE`.
- Docker Hub n'a plus d'image MinIO : `docker/minio/Dockerfile` la construit depuis les sources (ADR 0004).
