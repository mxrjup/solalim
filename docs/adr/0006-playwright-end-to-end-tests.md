# ADR 0006 : tests de bout en bout avec Playwright

Date : 2026-12-19. Statut : accepté. Suite de l'ADR 0002 (retrait de Cypress).

## Contexte

Le premier parcours du MVP existe : connexion, déconnexion, mot de passe temporaire (T18). L'ADR 0002 prévoyait d'ajouter Playwright à ce moment. La CI lance déjà la pile complète (job `e2e`, T32) et `npm run e2e:local` la lance sans Docker. Il faut aussi un retour rapide pendant le travail sur un écran, et un contrôle automatique de l'accessibilité (RGAA).

## Options

1. Cypress : écarté par l'ADR 0002 (binaire de plus de 500 Mo, un seul navigateur gratuit en parallèle).
2. Playwright seul sur la vraie pile : fidèle, mais il faut le back et une base (environ 15 s avec `e2e:local`, plusieurs minutes en CI).
3. Playwright sur la vraie pile, plus une partie des cas contre une API simulée (`page.route`), plus axe-core.

## Choix

Option 3.

- Outil : `@playwright/test` (Chromium en CI). Fichiers `front/e2e/*.e2e.ts` : Vitest ne les prend pas.
- Vraie pile : `npx playwright test` (CI, job `e2e`) ou `npm run e2e:local`. Comptes du seed, mot de passe `ci-seed-password-12` (valeur de test, la même en CI et en local).
- API simulée : fichiers `*.mock.e2e.ts`, aide `mockApi` dans `front/e2e/helpers.ts`. `npm run e2e:mock` construit le front, le sert avec `vite preview` et lance seulement ces tests : pas de back, pas de base, quelques secondes. La CI les lance aussi, sur la vraie pile (le `page.route` remplace alors l'API).
- Accessibilité : `@axe-core/playwright`, aide `expectAccessible`. Règles WCAG 2.1 A et AA (base du RGAA 4.1). Une violation « serious » ou « critical » fait échouer le test. `accessibility.e2e.ts` passe sur chaque page du routeur. axe ne couvre pas tout le RGAA : l'audit à la main reste nécessaire (T44, T45).
- Limite de l'API : 5 essais de connexion par IP et adresse en 15 min (ADR 0005, section 4). Un test de la vraie pile se connecte le moins possible ; les cas d'erreur utilisent une adresse inconnue.

## Conséquences

- Un écran nouveau ajoute ses tests e2e et sa page dans `accessibility.e2e.ts`.
- Une dépendance de développement en plus : `@axe-core/playwright` (licence MPL 2.0).
- Une API simulée peut s'écarter de la vraie : le contrat reste dans l'ADR 0005, et les cas importants tournent aussi sur la vraie pile.
