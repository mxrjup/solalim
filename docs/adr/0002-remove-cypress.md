# ADR 0002 : retirer Cypress

Date : 2026-12-11. Statut : accepté.

## Contexte

Cypress était installé avec un seul test, celui du modèle Vue : il cherche le texte « You did it! », absent de l'application. La CI ne le lançait pas (`CYPRESS_INSTALL_BINARY: '0'`). Le paquet télécharge un binaire de plus de 500 Mo et son plugin ESLint imposait un `@ts-ignore`.

Il n'existe aujourd'hui aucun parcours utilisateur stable à tester de bout en bout : l'authentification et les commandes sont à construire.

## Options

1. Garder Cypress et écrire de vrais tests maintenant.
2. Remplacer Cypress par Playwright maintenant.
3. Retirer Cypress et ne pas installer d'outil de bout en bout tant qu'il n'y a pas de parcours à protéger.

## Choix

Option 3. Le comportement actuel est couvert par les tests unitaires (Vitest pour le store et l'API du front, Jest + supertest pour l'API du back). La preuve bout en bout de cette PR est faite une fois, à la main, avec Playwright déjà présent sur la machine (sans dépendance ajoutée au dépôt).

Quand le premier parcours du MVP existe (connexion, puis commande), ajouter Playwright (`@playwright/test`) : il lance Chromium, Firefox et WebKit, tourne en CI sans service payant, et l'équipe l'utilise déjà pour les preuves.

## Coût de la migration

Supprimés : `front/cypress/`, `front/cypress.config.ts`, les scripts `test:e2e*`, 4 dépendances (cypress, eslint-plugin-cypress, start-server-and-test, npm-run-all2), la variable `CYPRESS_INSTALL_BINARY` de la CI. Rien à migrer : aucun test réel n'existait.
