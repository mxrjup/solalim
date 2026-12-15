# ADR 0003 : contrôler le titre de PR en CI à la place de husky

Date : 2026-12-11. Statut : accepté.

## Contexte

`front/package.json` lançait `husky` au `prepare`, avec deux hooks : `commitlint` sur le message de commit et `lint-staged` (`prettier --write` puis `eslint --fix`) avant le commit.

Ces hooks ne s'installaient jamais : le dépôt git est à la racine, pas dans `front/`. `npx husky` dans `front/` répond « .git can't be found » et `git config core.hooksPath` reste vide. Personne n'avait donc de hook actif.

La règle qui compte est sur `development` : fusion en squash, le **titre de la PR** devient le message du commit. Un contrôle local des commits ne protège pas ce titre.

## Options

1. Réparer husky : déplacer la configuration à la racine, avec un `package.json` racine (un outil de plus à la racine, contournable avec `--no-verify`).
2. Contrôler le titre de PR en CI avec commitlint, qui est déjà installé et configuré.
3. Ne rien contrôler.

## Choix

Option 2. Une étape du job `front` lance `npx commitlint` sur le titre de la PR (événement `pull_request` seulement). Elle fait partie de `ci-ok`, donc des rulesets. La configuration reste `front/commitlint.config.cjs` (pas de scope, types du projet).

Le lint et le format restent vérifiés par la CI (`npx eslint .`) et par le hook Claude Code `lint-changed.mjs`. Plus de `--fix` silencieux avant le commit.

## Coût de la migration

Supprimés : `front/.husky/`, le script `prepare`, la configuration `lint-staged`, 2 dépendances (husky, lint-staged). Ajoutée : une étape dans `.github/workflows/ci.yml`. Pour tester un titre en local : `cd front && echo "feat: …" | npx commitlint`.
