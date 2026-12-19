# Reprendre le projet

## Pour commencer

1. Lire `README.md` (lancement, commandes, Git), puis `docs/installation.md` si vous installez un serveur.
2. Lire l'ADR 0005 (`docs/adr/`) : c'est le contrat des comptes, des rôles et des routes.
3. `cp .env.example .env`, `make dev`, ouvrir http://localhost. Charger des données : voir `README.md`, section « Base de données et migrations » (communes, premier admin, jeu d'essai).
4. Lancer les contrôles de `tests-et-ci.md` avant toute PR.

## Où est quoi

| Besoin | Fichier ou dossier |
| --- | --- |
| Décisions d'architecture | `docs/adr/` (0001 SPA, 0002 Cypress retiré, 0003 commitlint, 0004 MinIO, 0005 comptes, 0008 commandes) |
| Plan du projet, tâches, protocole des agents | `docs/plan/` |
| Fonctions de l'application actuelle à conserver | `docs/heritage/inventaire-existant.md` |
| Audit de sécurité | `docs/audit-2026-12.md` |
| Audit d'accessibilité (RGAA) | `docs/qualite/` |
| Note de décision de la pile | `docs/decision/` |
| Design et couleurs | `docs/design-system.md` |
| Claude Code (plugins, hooks, agents) | `docs/claude-code.md`, `CLAUDE.md`, `.claude/` |
| Journal d'usage de l'IA | `docs/pfe/journal-ia.md` |

## Pièges connus

- Une route d'écriture sans `@Public()`, `@AllowPasswordChange()` ou `@ChecksRights()` répond 403.
- Une écriture sans `Origin: <APP_ORIGIN>` répond 403 (les tests HTTP doivent l'envoyer).
- `npx jest` seul échoue : utiliser `npm test` (Node 24).
- `APP_ORIGIN` doit être l'adresse exacte du navigateur : `localhost` et `127.0.0.1` sont deux origines.
- Un changement de `VITE_*` demande de reconstruire l'image du front.
- Le seed est refusé en production (`NODE_ENV=production`).
- Les hooks de `.claude/hooks/` bloquent des actions risquées : lire leur message, ne pas les contourner.

## Ce qui reste hors du dépôt

Le certificat HTTPS et le DNS, l'hébergement de la recette, les sauvegardes planifiées et la copie des sauvegardes hors du serveur (voir `docs/installation.md`).
