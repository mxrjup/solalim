# Claude Code dans Solalim

Ce document est pour les humains. `CLAUDE.md` ne garde que ce que Claude doit savoir à chaque session.

## Plugins

- `ponytail` (code minimal) et `agent-skills` (cycle spec → plan → build → review → ship, d'Addy Osmani). Ils sont déclarés dans `.claude/settings.json`.
- Installation, une seule fois par clone : ouvrir `claude`, accepter la confiance du dossier, puis lancer `make claude-plugins` dans un terminal. Ensuite `/reload-plugins`.
- `graphify` (graphe de code) n'est pas un plugin : c'est un outil Python officiel (Graphify-Labs/graphify). Une fois par machine : `make graphify` (il faut `uv`). Il installe un skill dans `~/.claude`, sans hook. Dans `claude`, lancer `/graphify .` crée le graphe dans `graphify-out/` (ignoré par git). Pour le même graphe que dans le cloud, sans LLM : `graphify extract . --code-only && graphify cluster-only . --no-label --no-viz`. Le fichier `.graphifyignore` limite le graphe à `front/`, `back/` et `scripts/`.
- Ces plugins viennent de dépôts tiers et peuvent lancer du code. Ne pas changer leur version sans relire. Mise à jour automatique : désactivée.

## Hooks (`.claude/hooks/`, déclarés dans `.claude/settings.json`)

| Quand | Script | Effet |
| --- | --- | --- |
| Après `Edit`/`Write` | `lint-changed.mjs` | eslint sur le seul fichier modifié (sans `--fix`). |
| Après `Edit`/`Write` | `prisma-reminder.mjs` | Si `schema.prisma` change : rappel de créer la migration dans la même PR. |
| Avant `Edit`/`Write` | `protect-files.mjs` | Bloque `.env*` (sauf `.env.example`), `.git/`, `package-lock.json`, `back/generated/` et les migrations Prisma déjà fusionnées. |
| Avant une commande Bash | `guard-bash.mjs` | Bloque `rm -rf` large, `git push` vers `main` ou `development`, push forcé, `--no-verify`, `git reset --hard`, `git clean -f`, `prisma migrate reset`, `docker compose down -v`, `DROP`/`TRUNCATE`. |
| Avant `gh pr create` ou `gh api repos/<o>/<r>/pulls` en POST | `pr-tests.mjs` | Lance `vitest` (si `front/` change) et `npm test` du back (si `back/` change). Un test qui échoue bloque la PR. Le hook se lance pour toute commande `gh` mais sort tout de suite si la commande ne crée pas de PR. |
| Même déclencheur | `pr-review.mjs` | En local : lance un agent séparé (`claude -p`) en lecture seule sur un fichier de diff (#221). Un problème bloquant bloque la PR une fois, avec le rapport. Le même commit n'est relu qu'une fois. En cloud : voir « Sessions cloud ». |
| Au démarrage | `session-context.mjs` | Donne la branche, les derniers commits, l'état de `node_modules` et l'identité git. En cloud, appelle d'abord `cloud-setup.mjs`. |

## Sessions cloud

Quand `CLAUDE_CODE_REMOTE=true` (session Claude Code sur le web) :

- `cloud-setup.mjs` (appelé au `startup` et au `resume`) lance `npm ci` dans `front/` et `back/`, puis installe `graphify` (`uv tool install graphifyy` et `graphify install --platform claude`) et ajoute son dossier au `PATH` des commandes suivantes. `npm ci` est sauté si `package-lock.json` n'a pas changé. Une étape qui échoue est signalée dans le contexte de session, sans bloquer la session. En local, le script ne fait rien.
- **Graphe de code** : après l'installation, `cloud-setup.mjs` construit le graphe à chaque `startup` et `resume` : `graphify extract . --code-only --force` puis `graphify cluster-only . --no-label --no-viz`. Le graphe est dans `graphify-out/` (ignoré par git). Il couvre `front/`, `back/` et `scripts/` (réglé par `.graphifyignore`). Il coûte **0 token** : `--code-only` est une analyse AST locale, sans LLM ni clé d'API, et `--no-label` évite que `cluster-only` demande à un LLM de nommer les groupes (vérifié : lancé sans aucun réseau, le rapport indique « Token cost: 0 input · 0 output »). Durée mesurée : quelques secondes (1 à 5 s) pour 76 fichiers de code (472 nœuds). Si graphify manque ou échoue, la session démarre sans graphe. Pour l'interroger : `graphify query "…"`, `graphify def NOM`, `graphify callers NOM`, ou le skill `/graphify`. Un fichier `.sql` n'est pas lu (il faudrait `graphifyy[sql]`) : les migrations Prisma n'entrent pas dans le graphe, et la ligne de session dit « some files skipped ».
- `pr-review.mjs` n'appelle pas `claude -p` (un `claude` lancé dans une session cloud n'a pas de connexion). Il bloque la création de la PR une fois par branche et demande à l'agent de la session de lancer le subagent `code-reviewer` du projet, avec le diff écrit dans un fichier de `.git/claude-pr-review/` (le subagent n'a pas Bash). Hors cloud, `claude -p` tourne en lecture seule : il lit le même fichier de diff avec Read, Grep et Glob ; Bash, Edit, Write, sous-agents et skills sont refusés (`--disallowedTools`, `--permission-mode dontAsk`). Une fois les points bloquants corrigés, la même commande passe.
- Limite : un thread cloud d'un projet claude.ai et une session avec plusieurs dépôts ne lisent pas les hooks de `.claude/settings.json` (ni lint, ni garde de PR, ni revue). Pour ces threads, le script d'environnement `scripts/cloud-env-setup.sh` installe les dépendances et copie les hooks dans les réglages utilisateur de la VM (voir plus bas). Les hooks restent disponibles dans un thread lancé sur ta machine (Remote Control).

### Script d'environnement cloud (une fois, par Marius)

`scripts/cloud-env-setup.sh` fait en cloud la même installation que `cloud-setup.mjs` : `npm ci` dans `front/` et `back/`, `graphify` (lien dans `/usr/local/bin`), et en option les plugins (`INSTALL_PLUGINS=1`). Il fait aussi trois choses pour que les threads de projet agissent comme en local :

- **Hooks** : `cloud-user-hooks.mjs` copie les hooks de `.claude/settings.json` dans `~/.claude/settings.json` de la VM. Il remplace `$CLAUDE_PROJECT_DIR` par le vrai chemin du dépôt : un thread de projet démarre dans `/home/user`, pas dans le dépôt, et sans ce remplacement chaque hook échoue (« Cannot find module », erreur qui ne bloque pas). Une session qui lit les deux fichiers de réglages lance chaque hook deux fois (sans gravité).
- **Identité git** : si `GIT_USER_NAME` et `GIT_USER_EMAIL` sont donnés, le script les met dans `git config --global`, sans signature (`commit.gpgsign=false` : la clé du conteneur est celle de Claude). Le conteneur réécrit `~/.gitconfig` après le script : `cloud-setup.mjs` refait donc la même chose à chaque démarrage de session. Sans ces variables, les commits cloud sont faits au nom de « Claude », ce que `CLAUDE.md` interdit.
- **RTK** ([rtk-ai/rtk](https://github.com/rtk-ai/rtk)) : le script installe la version `RTK_VERSION` (tag fixé en haut du script, `v1.3.0`) dans `/usr/local/bin`, copie `scripts/rtk-config.toml` dans `~/.config/rtk/config.toml`, puis lance `rtk init -g --auto-patch --no-trust-filters`, la même commande qu'en local. RTK réécrit les commandes shell connues (`git diff`, `vitest`, `gh pr view`…) pour que l'agent lise un résumé court. Les commandes qui affichent peu (`ls`, `grep`, `cat`, `git commit`…) ne sont pas réécrites : en mode auto, chaque réécriture coûte un tour de plus. Ne pas ajouter le hook `rtk hook claude` dans `.claude/settings.json` : `rtk init -g` l'ajoute déjà. Pour changer de version, modifier le tag et mettre à jour RTK en local (`rtk --version`). Les statistiques (`rtk gain`) ne durent pas : la VM est supprimée. En local, mettre la même liste `exclude_commands` dans la section `[hooks]` de `~/.config/rtk/config.toml`.

Il tourne en root, après le clonage du dépôt, et sort toujours avec le code 0. Pour l'activer : claude.ai/code, réglages du projet, Environment, choisir ou créer un environnement, ligne **Setup script**, puis coller (avec ton nom GitHub et ton e-mail noreply) :

```bash
#!/bin/bash
script="$(find / -xdev -maxdepth 5 -path '*/scripts/cloud-env-setup.sh' 2>/dev/null | head -1)"
[ -n "$script" ] && GIT_USER_NAME="ton-pseudo" GIT_USER_EMAIL="ID+ton-pseudo@users.noreply.github.com" bash "$script"
exit 0
```

Vérifier dans un nouveau thread : écrire dans `.env` doit être bloqué par le hook `protect-files`, et `git config user.name` doit donner ton pseudo.

Les plugins `ponytail` et `agent-skills` se règlent plutôt sur le compte claude.ai (claude.ai/customize/plugins) : les threads cloud les chargent seuls.
- Les marketplaces de `extraKnownMarketplaces` ne sont pas ajoutées dans un environnement hébergé : les plugins se règlent sur le compte claude.ai.

Points à connaître :

- Il faut avoir lancé `npm ci` dans `front/` et `back/`. Sinon les tests bloquent la PR.
- Les gardes sont un filet contre les erreurs, pas une barrière : une commande écrite pour les contourner peut passer. Les écritures par Bash (`echo >> .env`) ne passent pas par `protect-files.mjs`.
- La revue coûte des jetons (plafond de 3 $ par revue). Si `claude` n'est pas connecté, la revue est ignorée et la PR n'est pas bloquée.
- Tests des hooks : `node --test .claude/hooks/hooks.test.mjs`. À relancer après un changement dans `.claude/hooks/`.
- Après un compactage, Claude Code relit lui-même `CLAUDE.md`. Le projet n'a donc pas de hook de rappel.

## Tests de bout en bout sans Docker (`npm run e2e:local`)

Les sessions cloud n'ont pas de démon Docker. La CI lance les tests Playwright sur la vraie pile (job `e2e`). Pour les lancer en local sans Docker :

```bash
cd front && npm ci && npx playwright install chromium   # une fois
npm run e2e:local                                       # Node 24 ; environ 15 secondes
E2E_PARITY=false npm run e2e:local                      # pile construite drapeau de parité éteint (le MVP livré)
```

Le script `front/e2e/local.mjs` : démarre un PostgreSQL jetable (binaires `initdb` et `pg_ctl`, version 16 ou plus ; `PG_BIN` donne leur dossier si besoin ; en `root` il utilise l'utilisateur `postgres`), construit et lance le back avec migrations, communes et seed, construit le front, le sert avec un petit proxy (le rôle de nginx), lance Playwright, puis arrête tout. On peut passer des options à Playwright : `npm run e2e:local -- --grep "carte"`.

Retour plus rapide, sans back ni base : `npm run e2e:mock` lance seulement les tests `*.mock.e2e.ts`, contre une API simulée (`page.route`). Choix et règles (axe-core, comptes du seed) : ADR 0006.

Le stockage des images est remplacé par un dossier (`E2E_FAKE_STORAGE_DIR`, défini par le script). Cette variable est **refusée si `NODE_ENV=production`** et n'est dans aucun fichier compose : elle ne sert jamais en recette. Les tests écrits pour la CI (`front/e2e/*.e2e.ts`) tournent donc sans changement dans les deux modes. Limites : pas d'image de départ (le seed ne peut pas l'envoyer à MinIO), pas de HTTPS, pas d'en-têtes nginx.

## Subagents de revue (`.claude/agents/`)

- `code-reviewer` et `security-auditor` tournent sur Sonnet, `accessibility-tester` sur Haiku (champ `model:` de chaque fichier).
- `code-reviewer`, `security-auditor`, `accessibility-tester` viennent de VoltAgent/awesome-claude-code-subagents (licence MIT, voir `.claude/agents/NOTICE.md`). Ils lisent le code et ne le modifient pas.
- Les lancer avec : « utilise le subagent security-auditor sur les changements de la branche ».
- `accessibility-tester` parle de WCAG, mais le projet suit le RGAA : citer le critère RGAA dans le rapport. `security-auditor` est écrit pour des audits larges (SOC 2, ISO) : lui demander de se limiter au code de la branche.
- Ne pas changer ces fichiers sans relire le prompt. Ils sont du texte de tiers.

## Règles et skills du projet

- `.claude/rules/` : règles qui se chargent seulement quand Claude touche les fichiers concernés (front, back, dépendances).
- `.claude/skills/` : `prisma-migration` (changer le schéma) et `release` (publier une version, à lancer à la main).

## Routines des agents (travail autonome)

Deux agents travaillent seuls, en alternance : l'agent M (Claude de Marius : back, auth, base de données, infra, CI) et l'agent W (Claude de Wassim : front, aide, accessibilité, tests de bout en bout). Chaque agent est une routine du projet claude.ai de son humain, lancée toutes les 2 heures (M aux heures paires, W aux heures impaires). Les prompts, les règles et le protocole sont dans `docs/plan/protocole-agents.md` (sections D et E) : c'est ce fichier qui fait foi.

- **File de travail** : les issues GitHub. Chaque agent prend la première issue `status:ready` de son label (`agent:marius` ou `agent:wassim`), dans l'étape la plus basse (MVP, puis parité, puis optionnels).
- **Verrou** : chaque agent écrit `DÉBUT`, `EN COURS` et `FIN` dans son issue « Journal de l'agent M » (ou W). Une exécution ne démarre pas si la dernière entrée a moins de 60 minutes.
- **Revue croisée** : chaque agent relit les PR de l'autre. Auto-merge en squash quand la CI est verte et qu'une approbation est donnée. Les règles de refus sont en D.5 et D.5 bis.
- **Gardé aux humains** : la release `development` vers `main` et le tag, l'hébergement, le label `humain:ok`, les messages à Sabine. Un agent ne change jamais ses propres droits.
- **Branche en cloud** : si la session donne une branche (`claude/project-thread-…`), on pousse là ; sinon, si le proxy refuse `feat/…`, `claude/<type>-<sujet>` (D.10 n°1). Le titre de la PR garde le format Conventional Commits.
- **Arrêt** : à 70 % d'usage pour l'agent M (fenêtre de 5 h ou de 7 jours ; Wassim choisit sa règle pour l'agent W), après 90 minutes, ou quand aucune tâche n'est prête. Pas de pause entre deux tâches sinon.
