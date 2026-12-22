# API

Le contrat détaillé (formes JSON, textes d'erreur exacts) est dans `docs/adr/0005-authentication-roles-and-memberships.md`, section « Contrat d'API ». Cette page donne la liste des routes et leur protection. Derrière nginx, toutes les routes sont sous `/api`.

## Règles communes

- Refus par défaut : une route sans `@Public()` demande une session (401 sinon).
- Écriture (`POST`, `PUT`, `PATCH`, `DELETE`) : l'en-tête `Origin` doit valoir `APP_ORIGIN` (403 sinon).
- Une route d'écriture porte `@Public()`, `@AllowPasswordChange()` ou `@ChecksRights()` (le service appelle `PermissionService`) : sans l'un des trois, 403.
- Corps de requête : classes DTO avec `class-validator`, `whitelist` et `forbidNonWhitelisted` (un champ inconnu donne 400).
- Réponses de `/auth/*`, `/user/*` et `/account/*` : `Cache-Control: no-store`.

## Routes

| Route | Accès | Rôle |
| --- | --- | --- |
| `GET /health` | public | 200 si la base et MinIO répondent |
| `POST /auth/login`, `POST /auth/logout` | public | Ouvrir et fermer la session |
| `GET /auth/me` | session | Compte courant, régions, adhésions |
| `POST /auth/password` | session (permis avec mot de passe temporaire) | Changer son mot de passe |
| `POST /auth/impersonate/:userId`, `POST /auth/impersonate/stop` | admin national (le second : session de support) ; parité (`FEATURE_PARITE`, 404 sinon) | Agir en lecture seule « en tant que » un compte (1 h), puis revenir (ADR 0005, section 9) |
| `GET /network/page/:page` | public | Liste paginée (10), filtre `?region=<code INSEE>` |
| `GET /network/map` | public | Points de la carte |
| `GET /network/options` | session, droit de gérer les comptes | Réseaux gérés, pour choisir les réseaux d'un référent |
| `GET /network/:id` | public | Détail (les réseaux cachés ou inactifs hors périmètre : 404) |
| `POST /network`, `PUT /network/:id`, `DELETE /network/:id` | droits (matrice ADR 0005, section 7) | Créer, modifier, supprimer un réseau ; image envoyée en `multipart` (5 Mo, type vérifié par signature) |
| `GET /communes?q=&region=` | public | Recherche de communes (2 caractères au moins, 20 résultats) |
| `GET /region` | public | Les 18 régions |
| `GET /user/page/:page`, `GET /user/:id` | admin national ou régional | Comptes du périmètre (hors périmètre : 404) |
| `POST /user`, `PUT /user/:id` | droits | Créer (mot de passe temporaire rendu une seule fois), modifier |
| `POST /user/:id/deactivate`, `…/activate`, `…/password-reset` | droits | Arrêter, reprendre, remettre un mot de passe |
| `DELETE /user/:id` | admin national | Suppression définitive (RGPD) |
| `GET /account`, `PATCH /account` | session, parité (`FEATURE_PARITE`, 404 sinon) | Mon compte : lire, changer prénom, nom, téléphone (C11). L'e-mail ne change pas ici |
| `POST /account/leave` | session, parité ; refusé à un admin national ou régional (403 `ADMIN_ACCOUNT`) | Me désinscrire (C13) : fin des adhésions, compte arrêté, sessions fermées, cookie effacé |

## Codes d'erreur

| Code | Sens |
| --- | --- |
| 400 | Entrée invalide (message par champ) |
| 401 | Pas de session, session expirée, compte arrêté, mot de passe temporaire expiré |
| 403 | Origine refusée, droit absent, changement de mot de passe obligatoire, désinscription d'un admin (`ADMIN_ACCOUNT`), écriture pendant une session de support (`IMPERSONATION_READ_ONLY`) |
| 404 | Ressource inconnue, **ou hors périmètre** (on ne révèle pas ce qui existe) |
| 409 | Conflit, avec un champ `code` : `EMAIL_TAKEN`, `SELF_ACTION`, `LAST_NATIONAL_ADMIN`, `CONCURRENT_CHANGE`, `ACCOUNT_DISABLED`, `PASSWORD_CHANGE_PENDING`, `NOT_IMPERSONATING` |
| 429 | Trop d'essais de connexion |
