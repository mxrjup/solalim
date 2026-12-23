# API

Le contrat détaillé (formes JSON, textes d'erreur exacts) est dans `docs/adr/0005-authentication-roles-and-memberships.md`, section « Contrat d'API ». Cette page donne la liste des routes et leur protection. Derrière nginx, toutes les routes sont sous `/api`.

## Règles communes

- Refus par défaut : une route sans `@Public()` demande une session (401 sinon).
- Écriture (`POST`, `PUT`, `PATCH`, `DELETE`) : l'en-tête `Origin` doit valoir `APP_ORIGIN` (403 sinon).
- Une route d'écriture porte `@Public()`, `@AllowPasswordChange()` ou `@ChecksRights()` (le service appelle `PermissionService`) : sans l'un des trois, 403.
- Corps de requête : classes DTO avec `class-validator`, `whitelist` et `forbidNonWhitelisted` (un champ inconnu donne 400).
- Réponses de `/auth/*`, `/user/*`, `/account/*` et `/journal` : `Cache-Control: no-store`.

## Routes du MVP (toujours ouvertes)

| Route | Accès | Rôle |
| --- | --- | --- |
| `GET /health` | public | 200 si la base et MinIO répondent |
| `POST /auth/login`, `POST /auth/logout` | public | Ouvrir et fermer la session |
| `GET /auth/me` | session | Compte courant, régions, adhésions |
| `POST /auth/password` | session (permis avec mot de passe temporaire) | Changer son mot de passe |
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

## Routes de parité (404 si `FEATURE_PARITE` est éteint)

Ces routes portent `@Parity()` (`back/src/config/parity.guard.ts`). Drapeau éteint (le cas du MVP), elles répondent 404 comme si elles n'existaient pas. Les formes JSON et les droits détaillés sont dans l'ADR 0008 (section « Routes ») et l'ADR 0009. « Gestionnaire » : référent du réseau, admin régional de sa région, admin national. « Selon §8 » : droits de l'ADR 0008, section 8, selon le rôle et l'état de la commande.

| Route | Accès | Rôle |
| --- | --- | --- |
| `POST /auth/register` | public, limite d'essais | Inscription d'un nouveau compte (V4) |
| `POST /auth/password/forgot`, `POST /auth/password/reset` | public, limite d'essais | Mot de passe oublié : lien à usage unique, 1 h (ADR 0009) |
| `POST /auth/impersonate/:userId`, `POST /auth/impersonate/stop` | admin national (le second : session de support) | Agir en lecture seule « en tant que » un compte (1 h), puis revenir (ADR 0005, section 9) |
| `GET /account`, `PATCH /account` | session | Mon compte : lire, changer prénom, nom, téléphone (C11). L'e-mail ne change pas ici |
| `POST /account/leave` | session ; refusé à un admin national ou régional (403 `ADMIN_ACCOUNT`) | Me désinscrire (C13) : fin des adhésions, compte arrêté, sessions fermées, cookie effacé |
| `GET /network/:id/subgroup` | membre, gestionnaire | Sous-groupes d'un réseau |
| `POST /network/:id/subgroup`, `PUT /subgroup/:id`, `DELETE /subgroup/:id` | gestionnaire | Créer, renommer, supprimer un sous-groupe |
| `POST /network/:id/candidacy`, `DELETE /network/:id/candidacy` | session | Poser ou retirer sa candidature |
| `POST /network/:id/leave` | session | Quitter un réseau |
| `GET /candidacy` | session | Candidatures en attente des réseaux que je gère |
| `PUT /network/:id/candidacy/:userId`, `PUT /network/:id/validation` | gestionnaire | Accepter ou refuser une candidature ; validation automatique |
| `GET /network/:id/member`, `PUT /network/:id/member/:userId` | gestionnaire | Lister les membres, changer leurs rôles et leur sous-groupe |
| `GET /network/:id/directory` | membre, gestionnaire | Annuaire du réseau (un membre voit les référents, les producteurs et les admins de son sous-groupe ; un simple candidat : 403) |
| `GET /network/:id/delivery`, `GET /delivery/:id` | selon §8 | Commandes d'un réseau, détail d'une commande |
| `POST /network/:id/delivery`, `PUT /delivery/:id`, `DELETE /delivery/:id` | selon §8 | Créer (ou copier), modifier, supprimer une commande |
| `POST /delivery/:id/state` | selon §8 | Changer l'état (A à E) |
| `POST /network/:id/delivery/delete-empty` | gestionnaire ; producteur : ses commandes | Supprimer les commandes sans achat |
| `POST /delivery/:id/product`, `PUT /product/:id`, `DELETE /product/:id` | selon §8 | Gérer les produits |
| `POST /delivery/:id/product/order`, `POST /delivery/:id/product/import`, `POST /product/:id/image` | selon §8 | Ordre des produits, copie depuis une autre commande, image (5 Mo) |
| `GET /delivery/:id/purchase/me`, `PUT /delivery/:id/purchase/me` | acheteur | Lire et écrire mes achats (état B) |
| `GET /delivery/:id/purchase`, `PUT /delivery/:id/purchase/:userId` | selon §8 | Grille des achats, saisie pour un membre |
| `GET /delivery/:id/purchase/summary`, `…/summary.xlsx`, `…/summary.pdf`, `…/cards.pdf` | selon §8 | Récapitulatif et exports (`Cache-Control: no-store`) |
| `GET /network/:id/crosstab`, `GET /network/:id/crosstab/pdf` | selon §8 | Tableau croisé acheteurs et commandes |
| `GET /delivery/:id/invoice-mail`, `POST /delivery/:id/invoice-mail` | gestionnaire | Aperçu (tout état) et envoi (commande gelée seulement, 409 `WRONG_STATE` sinon) du récapitulatif aux acheteurs (G16, ADR 0009) |
| `GET /purchase/history`, `GET /ranking/me` | session | Mon historique d'achats, mon rang |
| `GET /ranking` | admin national | Classement des acheteurs (50 par page) |
| `GET /message`, `POST /message`, `PUT /message/:id`, `DELETE /message/:id` | selon ADR 0008, section 5 | Messages affichés avec les commandes ouvertes |
| `GET /producer/map`, `GET /producer/:id` | public | Carte et fiche publique d'un producteur |
| `PUT /producer/:id/profile`, `POST /producer/:id/image` | selon ADR 0008, section 11 | Écrire sa fiche de producteur |
| `GET /page`, `GET /page/:slug` | public | Pages de contenu (accueil, mentions légales…) |
| `PUT /page/:slug`, `DELETE /page/:slug` | admin national | Écrire ou supprimer une page |
| `GET /journal` | admin national | Les 1 024 dernières actions |

Pour vérifier cette liste : `grep -rn "@Get\|@Post\|@Put\|@Patch\|@Delete\|@Parity" back/src --include=*.controller.ts`. Un `@Parity()` posé sur la classe vaut pour toutes ses routes.

## Codes d'erreur

| Code | Sens |
| --- | --- |
| 400 | Entrée invalide (message par champ) |
| 401 | Pas de session, session expirée, compte arrêté, mot de passe temporaire expiré |
| 403 | Origine refusée, droit absent, changement de mot de passe obligatoire, désinscription d'un admin (`ADMIN_ACCOUNT`), écriture pendant une session de support (`IMPERSONATION_READ_ONLY`) |
| 404 | Ressource inconnue, **ou hors périmètre** (on ne révèle pas ce qui existe), **ou route de parité avec `FEATURE_PARITE` éteint** |
| 409 | Conflit, avec un champ `code` (voir aussi la liste de parité plus bas) : `EMAIL_TAKEN`, `SELF_ACTION`, `LAST_NATIONAL_ADMIN`, `CONCURRENT_CHANGE`, `ACCOUNT_DISABLED`, `PASSWORD_CHANGE_PENDING`, `NOT_IMPERSONATING` |
| 429 | Trop d'essais de connexion, d'inscription ou de mot de passe oublié ; plus de 300 lectures par minute d'une même route publique depuis une même adresse. En-tête `Retry-After` |

### Codes ajoutés par les routes de parité

| Code | Statut | Sens |
| --- | --- | --- |
| `SELF_ACTION`, `FIELD_NOT_ALLOWED`, `FORBIDDEN` | 403 | Agir sur soi-même (candidature, membre) ; champ de commande interdit à cet appelant ; droit absent |
| `RESET_LINK_INVALID`, `TEXT_TOO_LONG` | 400 | Lien de mot de passe oublié invalide ou expiré ; texte riche trop long |
| `DELIVERY_STATE`, `DELIVERY_NOT_EMPTY`, `PRODUCT_HAS_PURCHASES`, `WRONG_STATE` | 409 | Action refusée dans l'état de la commande ; commande avec des achats ; produit déjà acheté ; envoi du récapitulatif hors état gelé |
| `SUBGROUP_NOT_EMPTY`, `SUBGROUP_NAME_TAKEN`, `ALREADY_MEMBER`, `NETWORK_INACTIVE`, `NETWORK_NOT_EMPTY`, `PAGE_CONFLICT` | 409 | Sous-groupe avec des membres ; nom déjà pris ; déjà membre ; réseau arrêté ; réseau avec des commandes ; page déjà écrite ailleurs |
| `TOO_SOON` | 429 | Un seul envoi du récapitulatif par heure et par commande |
| `MAIL_DISABLED` | 503 | Envoi demandé alors que `SMTP_HOST` est vide |
