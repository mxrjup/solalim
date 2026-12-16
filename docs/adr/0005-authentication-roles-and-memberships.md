# ADR 0005 : authentification, rôles et adhésions

Date : 2026-12-16. Statut : **proposé** par l'agent M (tâche T10, #101). À relire par l'agent W (le contrat suffit-il pour les écrans ?) et par le sous-agent `security-auditor`, puis à approuver par Marius et Wassim.

## Contexte

Aujourd'hui aucune route n'est protégée : tout le monde peut créer, modifier et supprimer un réseau. Le MVP (lettre de mission) demande des comptes, trois rôles de gestion et des droits par région. L'application actuelle en production (Django, `docs/heritage/inventaire-existant.md`) a déjà un modèle de rôles : adhésion par réseau, rôles cumulables, historisée. Règle du projet : **aucune régression**. Le nouveau modèle doit donc pouvoir porter toutes les fonctions de l'inventaire, même si le MVP n'en utilise qu'une partie.

Contraintes : une seule instance du back, PostgreSQL déjà là, pas de service de plus (pas de Redis), public peu à l'aise avec l'informatique, RGPD, éco-conception (peu de dépendances).

## Décisions

### 1. Session côté serveur dans PostgreSQL, cookie `httpOnly`

- Table `Session` : `id` (empreinte SHA-256 du jeton, en hexadécimal), `userId`, `createdAt`, `lastSeenAt`, `expiresAt`. Le jeton lui-même (32 octets aléatoires de `crypto.randomBytes`, en base64url) n'est jamais écrit en base : une fuite de la table ne donne pas de session valide.
- Cookie : `HttpOnly`, `SameSite=Lax`, `Path=/`, pas de `Domain`. En recette et en production il est `Secure` et s'appelle `__Host-solalim_sid` (le préfixe `__Host-` impose `Secure`, `Path=/` et l'absence de `Domain` : un sous-domaine ne peut pas injecter un cookie). En développement local (HTTP) : `solalim_sid`, sans `Secure`. Variable `COOKIE_SECURE` (vraie par défaut hors `NODE_ENV=development`) ; le back **refuse de démarrer** avec `NODE_ENV=production` et `COOKIE_SECURE=false`.
- Durée : 8 heures sans activité (la durée glisse à chaque requête, mais l'écriture en base se fait au plus une fois par minute), et 7 jours au maximum depuis la connexion.
- Une nouvelle session à chaque connexion (pas de réutilisation d'un cookie envoyé avant la connexion). La déconnexion supprime la ligne. Désactiver un compte ou remettre un mot de passe temporaire supprime **toutes** les sessions du compte. Changer son mot de passe supprime toutes les sessions **sauf la courante**.
- Les sessions expirées sont supprimées à chaque connexion (`deleteMany`). Une tâche planifiée n'est pas nécessaire à cette taille.
- Un garde Nest global lit le cookie, charge la session et l'utilisateur, refuse (401) si la session est absente, expirée ou si le compte est désactivé, et met `request.user`. Rôle global, régions et adhésions sont relus en base à chaque requête, jamais copiés dans la session : un changement de droits agit tout de suite.
- **Refus par défaut pour toutes les routes** : une route sans session n'est permise que si elle porte le décorateur explicite `@Public()` (liste et détail des réseaux, `GET /region`, `POST /auth/login`, `POST /auth/logout`). Une route oubliée est donc fermée, en lecture comme en écriture.
- Les réponses de `/auth/*` et `/user/*` portent `Cache-Control: no-store`. Aucun journal (nginx, back) n'enregistre les corps de réponse.

### 2. Contrôle de l'origine (protection CSRF)

Le cookie est `SameSite=Lax` : un site tiers ne peut pas faire envoyer le cookie par un `POST`. Par défense en plus, un garde global contrôle l'en-tête `Origin` de toute requête `POST`, `PUT`, `PATCH` ou `DELETE` : il doit être égal à `APP_ORIGIN` (nouvelle variable d'environnement, par exemple `https://recette.solalim.example`). Sinon 403 `Invalid origin`. Une écriture **sans** `Origin` est refusée aussi (la SPA l'envoie toujours ; `Origin: null` est refusé par l'égalité). Le back n'active **pas** CORS (pas de `enableCors`) et ne le fera jamais avec `credentials: true` et une origine libre. `APP_ORIGIN` est validée dans `env.ts` (`schéma://hôte[:port]`, sans `/` final), sinon le back ne démarre pas. Ce garde passe avant `multer` : un envoi de fichier refusé n'est pas lu. Pas de jeton CSRF : le front est une SPA qui parle à l'API sur la même origine (nginx).

### 3. Mots de passe : `scrypt` de Node

- `crypto.scrypt` (aucune dépendance native à compiler) avec `N = 65536`, `r = 8`, `p = 2`, sel de 16 octets, clé de 64 octets. C'est un des réglages minimaux de l'OWASP (64 Mio de mémoire). `maxmem` est fixé à 128 Mio. Mesure à faire dans T14 : si le calcul dépasse 250 ms sur la recette, baisser à `N = 32768, r = 8, p = 3`.
- Forme stockée : `scrypt$N$r$p$sel$empreinte` (base64). Les paramètres sont dans la valeur : on peut les durcir plus tard et refaire l'empreinte à la prochaine connexion.
- Comparaison avec `crypto.timingSafeEqual`, après avoir vérifié que les deux longueurs sont égales (une valeur stockée mal formée échoue comme un mauvais mot de passe, sans erreur 500). Pour une adresse inconnue **et pour un compte désactivé**, le back calcule et compare quand même une empreinte avant de répondre : le temps de réponse ne dit ni si le compte existe, ni s'il est désactivé.
- Déni de service : `crypto.scrypt` utilise le pool de threads de libuv (4 par défaut), partagé avec le DNS et les fichiers. Un petit sémaphore limite à **2 calculs scrypt simultanés** ; au-delà, 503 `Server busy` avec `Retry-After: 2`. `UV_THREADPOOL_SIZE=8` est réglé dans les fichiers compose. Mémoire à prévoir pour le conteneur du back : 512 Mio au moins (2 × 64 Mio de scrypt, plus Node).
- Longueur : **12 caractères au moins**, 128 au plus. Aucune autre règle de composition (les recommandations de la CNIL et du NIST la déconseillent). Le mot de passe ne doit pas être égal à l'adresse e-mail. Une liste de mots de passe courants est écartée pour le MVP (voir « Alternatives »).
- Mot de passe temporaire : 16 caractères tirés avec `crypto.randomInt` dans un alphabet sans lettres ambiguës. Le compte porte `mustChangePassword = true` et `temporaryPasswordExpiresAt` (7 jours) : après cette date le compte répond 401 jusqu'à une nouvelle remise (`password-reset`). Tant que `mustChangePassword` est vrai, la seule route permise (après `GET /auth/me` et `POST /auth/logout`) est `POST /auth/password`. Les autres routes répondent 403 `Password change required`.

### 4. Limite d'essais de connexion

`@nestjs/throttler` sur `POST /auth/login` : 5 essais par 15 minutes pour la clé `IP + adresse e-mail`, 30 par 15 minutes par IP seule, et 50 par heure par adresse e-mail seule (limite lente contre un attaquant qui change d'IP : elle ralentit sans verrouiller le vrai utilisateur plus de quelques minutes). `POST /auth/password` : 5 essais par 15 minutes par compte (une session volée ne sert pas à deviner `currentPassword`). Au-delà : 429 avec `Retry-After`. La clé normalise l'adresse **avant** la validation (texte seulement, `trim`, NFKC, minuscules), et la base a un index unique sur l'adresse normalisée. Un succès ne remet pas le compteur à zéro : cinq connexions réussies en 15 minutes donnent aussi un 429, et un bureau derrière une même IP peut se gêner sur un même compte (le front affiche « Trop d'essais. Attendez un peu »).
- **IP réelle** : nginx envoie `proxy_set_header X-Forwarded-For $remote_addr;` (et non `$proxy_add_x_forwarded_for`, qui garde une valeur envoyée par le client) et le back règle `trust proxy` sur un seul saut. Si l'hébergeur place un proxy devant nginx, il faut le module `real_ip` côté nginx, sinon tous les visiteurs partagent une même IP et une personne peut bloquer tout le monde. À vérifier en recette (IP vue par le back). Le compteur est en mémoire : il est remis à zéro au redémarrage (acceptable avec une seule instance ; passer à un stockage partagé si on ajoute des instances).

### 5. Création, désactivation et suppression des comptes

- **Pas d'inscription publique dans le MVP** (R8). Un admin crée le compte : le back renvoie le mot de passe temporaire **une seule fois**, dans la réponse. Il n'est jamais écrit dans le journal ni dans les logs.
- **Désactiver** (`active = false`) : le compte ne peut plus se connecter, ses sessions sont supprimées, l'historique reste. Réversible.
- **Supprimer définitivement** (RGPD, droit à l'effacement) : admin national seulement. Le journal ne contient que des **identifiants**, jamais d'adresse e-mail ni de nom (l'écran du journal résout le nom à l'affichage, et affiche « compte supprimé » quand il n'existe plus). Le back fait, **dans une seule transaction** : `authorId = NULL` sur les entrées écrites par la personne (`onDelete: SetNull`), `details = NULL` sur les entrées dont `targetType = 'User'` et `targetId` est cet id, puis suppression du compte, de ses adhésions, de ses liens de région et de ses sessions. Le journal est purgé après 12 mois. Les sauvegardes gardent la donnée jusqu'à leur expiration (à écrire dans le guide de sauvegarde, tâche #132).
- Garde-fous : on ne se désactive pas et on ne se supprime pas soi-même ; on ne retire pas le dernier admin national actif, que ce soit par désactivation, suppression **ou changement de `globalRole`** (409).
- Premier compte : une commande `npm run create-admin` (T13) demande l'adresse e-mail (argument), génère un mot de passe temporaire (`mustChangePassword = true`) et l'affiche une fois. Aucun mot de passe dans `.env` ni dans les fichiers compose. Aucun compte par défaut.

### 6. Modèle des rôles : compatible avec l'app actuelle

Deux niveaux.

**Rôle global** (`User.globalRole`) : `NONE`, `REGIONAL_ADMIN` ou `NATIONAL_ADMIN`.
- Un admin régional a **une ou plusieurs régions** : table `RegionAdmin(userId, regionId)`.
- `Region` : les 18 régions fixes, avec le code INSEE.
- La région d'un réseau est **déduite de sa commune** (`Network.communeId` → `Commune.regionId`), comme dans l'app actuelle.

**Adhésion par réseau** (`NetworkMembership`), comme `is_buyer`, `is_candidate`, `is_producer`, `is_staff` et `is_subgroup_staff` de l'app actuelle :
- une ligne par utilisateur, réseau et période : `isBuyer`, `isCandidate`, `isProducer`, `isReferent` (« admin réseau »), `isRegulator` (admin de sous-groupe), `validFrom`, `validUntil` ;
- **rôles cumulables** : plusieurs booléens vrais sur la même ligne ;
- **historisée** : une modification ferme la ligne en cours (`validUntil = maintenant`) et en crée une nouvelle. L'adhésion courante est celle dont `validUntil` est `NULL`. Une contrainte unique partielle garantit au plus une ligne courante par utilisateur et réseau ;
- `subgroupId` (facultatif) est ajouté avec les sous-groupes, à l'étape parité (P02). Le MVP n'utilise que `isReferent`.

Le MVP crée des admins nationaux, des admins régionaux et des référents (R8). Les rôles acheteur, candidat, producteur et régulateur existent dans le modèle dès T11, mais aucune route ne les donne avant la parité : il n'y aura donc pas de migration cassante.

Alternatives pour le modèle : voir « Alternatives écartées ».

### 7. Matrice des droits (R6)

« Périmètre » d'un admin régional = les réseaux dont la commune est dans une de ses régions. « Périmètre » d'un référent = les réseaux où il a une adhésion courante avec `isReferent`.

| Action | Visiteur | Référent | Admin régional | Admin national |
|---|---|---|---|---|
| Voir la liste et le détail des réseaux (`visible` et `active`) | oui | oui | oui | oui |
| Voir les réseaux non visibles ou inactifs (404 pour le visiteur) | non | ses réseaux | son périmètre | tous |
| Créer un réseau | non | non | dans ses régions | partout |
| Modifier un réseau | non | ses réseaux : nom, descriptions, image, position | son périmètre : tout | tout |
| Changer `visible`, `active` ou la commune d'un réseau | non | non | son périmètre (la nouvelle commune doit rester dans ses régions) | tout |
| Supprimer un réseau | non | non | son périmètre | tout |
| Lister les comptes | non | non | les référents de son périmètre | tous |
| Créer un compte | non | non | un référent, pour des réseaux de son périmètre | tout rôle |
| Modifier, désactiver, remettre un mot de passe | non | son propre mot de passe | les comptes `NONE` dont **toutes** les adhésions référent sont dans son périmètre | tous (sauf soi-même pour la désactivation) |
| Changer `globalRole` ou les régions d'un compte (personne ne change les siens) | non | non | non | oui |
| Supprimer un compte définitivement | non | non | non | oui |
| Changer son propre mot de passe | non | oui | oui | oui |

Règles :
- Sans session : **401**. Écriture hors périmètre : **403** (la ressource existe et est publique). Lecture d'un **compte** ou d'un réseau caché hors périmètre : **404** (on ne révèle pas ce qui existe).
- Les filtres de lecture des réseaux (`visible` et `active`, périmètre) s'appliquent à `GET /network/page/:page`, à son `total` et à `GET /network/:id`.
- Un admin régional agit seulement sur un compte dont `globalRole = NONE` et dont **toutes** les adhésions référent sont dans son périmètre. Un référent de deux régions ne dépend donc que de l'admin national. `referentNetworkIds` ne touche que les réseaux du périmètre de l'appelant : les autres adhésions restent intactes.
- `globalRole` et `regionIds` ne changent que par un admin national, aussi dans `PUT /user/:id`.
- Un référent qui envoie `communeId`, `visible` ou `active` dans `PUT /network/:id` reçoit un **403** `Field not allowed` (DTO d'entrée unique, le service refuse le champ). La création et le changement de commune vérifient la commune **du corps de la requête** contre les régions de l'appelant.
- Le droit est vérifié **avant** tout envoi d'image vers MinIO (garde ou début de service).
- Les droits se calculent dans un service unique (`PermissionService`), testé par une table rôle × action × région.

### 8. Journalisation

`JournalEntry` : `id`, `createdAt`, `authorId` (nullable), `action`, `targetType`, `targetId`, `details` (JSON, sans donnée personnelle). Actions écrites par le MVP : `LOGIN_OK`, `LOGIN_FAILED`, `LOGOUT`, `PASSWORD_CHANGED`, `USER_CREATED`, `USER_UPDATED`, `USER_DEACTIVATED`, `USER_ACTIVATED`, `USER_PASSWORD_RESET`, `USER_DELETED`, `NETWORK_CREATED`, `NETWORK_UPDATED`, `NETWORK_DELETED`.
- Une connexion refusée écrit seulement l'identifiant du compte quand il existe (`targetId`). Jamais l'adresse saisie (une faute de frappe pourrait être un mot de passe). Les connexions refusées sur comptes existants sont limitées à 100 par compte et par jour pour que la table ne grossisse pas sans fin.
- Conservation : 12 mois, puis purge (tâche planifiée simple au démarrage du back).
- Ni mot de passe, ni jeton, ni **adresse IP** dans la base. Les IP restent dans les logs de nginx (durée réglée avec l'hébergeur).
- Les écrans du journal viennent à l'étape parité (P24).

## Contrat d'API

Format d'erreur : celui de NestJS, `{ "statusCode": 400, "error": "Bad Request", "message": ["name should not be empty"] }`. Pour un 400, `message` est un tableau de textes **class-validator en anglais** ; le front les traduit (T27, `front/src/config/axios.ts`). Les autres erreurs ont un `message` texte fixe, donné ci-dessous : le front les traduit par code d'état. Les listes sont paginées avec **`{ items, total, pageSize }`** (comme `GET /network/page/:page` depuis T25), `pageSize = 10`, pages numérotées à partir de 1. Les dates sont en ISO 8601 UTC. Les DTO de réponse sont construits **champ par champ** (liste blanche, jamais `{ secret, ...reste }`) : un test vérifie qu'aucune réponse de `/auth` ni de `/user` ne contient `scrypt$` ni `passwordHash`.

### Types

```ts
type GlobalRole = 'NONE' | 'REGIONAL_ADMIN' | 'NATIONAL_ADMIN'
type MembershipRole = 'BUYER' | 'CANDIDATE' | 'PRODUCER' | 'REFERENT' | 'REGULATOR'

interface RegionDto { id: number; code: string; name: string }   // code = code INSEE de la région

interface MembershipDto { networkId: number; networkName: string; roles: MembershipRole[]; validFrom: string }

interface AuthMeDto {            // GET /auth/me et réponse de POST /auth/login
  id: number
  email: string
  firstName: string
  lastName: string
  globalRole: GlobalRole
  regions: RegionDto[]           // vide sauf pour REGIONAL_ADMIN
  memberships: MembershipDto[]   // adhésions courantes (validUntil nul)
  mustChangePassword: boolean
}

interface UserDto {              // même forme que AuthMeDto, plus ci-dessous ; pour un admin régional, `memberships` ne contient que les réseaux de son périmètre
  active: boolean
  createdAt: string
  lastLoginAt: string | null
}
```

### Routes d'authentification (T14, T15)

| Route | Corps | Succès | Erreurs |
|---|---|---|---|
| `POST /auth/login` | `{ email, password }` | 200 `AuthMeDto` + `Set-Cookie` | 400 par champ ; 401 `Invalid credentials` (message unique : compte inconnu, mauvais mot de passe, compte désactivé ou mot de passe temporaire expiré) ; 403 `Invalid origin` ; 429 `Too Many Requests` + `Retry-After` ; 503 `Server busy` + `Retry-After` |
| `POST /auth/logout` | aucun | 204 + cookie effacé (aussi sans session) | 403 `Invalid origin` |
| `GET /auth/me` | | 200 `AuthMeDto` | 401 `Unauthorized` |
| `POST /auth/password` | `{ currentPassword, newPassword }` | 204 ; les autres sessions du compte sont supprimées, la session courante reste | 400 par champ (`newPassword` : 12 à 128 caractères, différent de l'adresse e-mail et du mot de passe actuel) ; 400 `currentPassword is incorrect` ; 401 ; 403 `Invalid origin` |

DTO d'entrée : `email` (`@IsEmail`, 254 caractères au plus, mis en minuscules), `password` et `currentPassword` (`@IsString`, non vides, 128 au plus), `newPassword` (`@IsString`, `@MinLength(12)`, `@MaxLength(128)`).

### Routes des réseaux (T16 protège l'existant ; T22 ajoute la région)

Les routes de T25 ne changent pas de forme. Ce qui change : `POST /network`, `PUT /network/:id` et `DELETE /network/:id` exigent une session et les droits de la matrice. Nouveaux codes : **401** `Unauthorized` sans session, **403** `Forbidden` hors périmètre. `GET /region` (public) renvoie `RegionDto[]`.

### Routes des comptes (T17)

| Route | Corps | Succès | Erreurs |
|---|---|---|---|
| `GET /user/page/:page` | | 200 `{ items: UserDto[], total, pageSize }` dans le périmètre de l'appelant | 401, 403 |
| `GET /user/:id` | | 200 `UserDto` | 401, 403 (pas de droit de gestion des comptes), 404 `User not found` (inexistant **ou hors périmètre**) |
| `POST /user` | `CreateUserDto` | 201 `{ user: UserDto, temporaryPassword: string }` (le mot de passe n'est renvoyé que cette fois) | 400 par champ, 401, 403, 409 `A user with this email already exists` |
| `PUT /user/:id` | `UpdateUserDto` | 200 `UserDto` | 400, 401, 403 (par exemple `globalRole` par un non-national), 404, 409 (même e-mail, dernier admin national) |
| `POST /user/:id/deactivate` | aucun | 200 `UserDto` | 401, 403, 404, 409 `You cannot deactivate yourself` ou `The last national admin cannot be removed` |
| `POST /user/:id/activate` | aucun | 200 `UserDto` | 401, 403, 404 |
| `POST /user/:id/password-reset` | aucun | 200 `{ temporaryPassword: string }` | 401, 403, 404 |
| `DELETE /user/:id` | aucun | 204 | 401, 403 (admin national seulement), 404, 409 (soi-même, dernier admin national) |

```ts
interface CreateUserDto {
  email: string                    // @IsEmail, unique, 254 au plus
  firstName: string                // @IsString, non vide, 100 au plus
  lastName: string                 // idem
  globalRole?: GlobalRole          // défaut NONE ; REGIONAL_ADMIN et NATIONAL_ADMIN : admin national seulement
  regionIds?: number[]             // requis et non vide si globalRole = REGIONAL_ADMIN, interdit sinon
  referentNetworkIds?: number[]    // réseaux où le compte devient référent (dans le périmètre de l'appelant)
}
type UpdateUserDto = Partial<CreateUserDto>
```

`PUT /user/:id` remplace les valeurs données ; `regionIds` et `referentNetworkIds` remplacent la liste entière (le back ferme les anciennes adhésions et ouvre les nouvelles, voir 6). Un champ inconnu donne un 400 (`property x should not exist`, comme le reste de l'API).

### Ce que le front peut construire sur ce contrat

Écrans T18 à T23 : `/connexion` (login, erreur 401 et 429), changement de mot de passe forcé (`mustChangePassword`), menu selon `globalRole` et `memberships`, page 403, liste paginée des comptes, formulaire de création avec mot de passe temporaire affiché une fois, modification, désactivation, suppression à double confirmation.

## Alternatives écartées

- **JWT** : impossible à révoquer sans liste côté serveur (désactivation d'un compte, déconnexion), donc aucun gain par rapport à une session en base ; plus de code pour les rotations. Écarté.
- **Sessions en mémoire ou Redis** : perdues au redémarrage, ou un service de plus à héberger. PostgreSQL est déjà là et le trafic est faible.
- **Passport, `better-auth`, Keycloak, Auth0** : une dépendance (ou un service) de plus pour un cas simple (e-mail et mot de passe, trois rôles). Keycloak demande un serveur Java de plus. À reconsidérer si la fédération d'identité devient un besoin.
- **`bcrypt` ou `argon2`** : paquets natifs à compiler dans l'image Docker. `scrypt` est dans Node, reconnu par l'OWASP. Si l'on veut `argon2id` plus tard, la forme stockée porte l'algorithme : la migration se fait à la connexion.
- **Jeton CSRF** : inutile avec `SameSite=Lax`, une seule origine et le contrôle de `Origin`.
- **`SameSite=Strict`** : un lien venant d'un e-mail ou d'un autre site arriverait déconnecté. `Lax` suffit avec le contrôle d'origine.
- **Liste de mots de passe courants** (HIBP, listes locales) : utile mais demande un fichier à embarquer ou un appel externe. Écartée pour le MVP ; la longueur de 12 caractères réduit déjà le risque. À ajouter si l'audit l'exige.
- **Rôles par tables séparées** (`Buyer`, `Producer`…) : l'app actuelle les a en booléens sur l'adhésion ; la compatibilité de la reprise d'usage et des écrans de la parité est plus simple ainsi.
- **Un seul rôle par adhésion** (énumération) : casse les rôles cumulables de l'app actuelle (un producteur peut aussi être acheteur).
- **Inscription publique dès le MVP** : demande un e-mail de confirmation, donc le SMTP (R17, #196). Reportée à la parité.

## Conséquences

- Nouveaux modèles Prisma (T11) : `User`, `Session`, `Region`, `RegionAdmin`, `Commune`, `NetworkMembership`, `JournalEntry`. Un champ `ouverte` sur `Region` est ajouté si l'option A du parcours national est retenue (voir `docs/plan/parcours-national-options.md`).
- Nouvelles variables d'environnement (à ajouter dans `env.ts`, `.env.example` et les deux fichiers compose) : `APP_ORIGIN`, `COOKIE_SECURE` ; `UV_THREADPOOL_SIZE=8` dans les fichiers compose. T11 ajoute aussi `User.mustChangePassword`, `User.temporaryPasswordExpiresAt`, `User.lastLoginAt` et l'index unique sur l'adresse normalisée.
- nginx : `X-Forwarded-For $remote_addr` et `Cache-Control: no-store` pour `/auth` et `/user` (tâche #129).
- Nouvelle dépendance du back : `@nestjs/throttler`. Aucune autre.
- Toute route d'écriture future est refusée tant qu'elle n'a pas de règle de droit explicite.
- La recette doit servir le site en HTTPS (cookie `Secure`) : à vérifier dans T43 et T44.
- Le contrat est figé à la fusion de cet ADR. Un changement ensuite = une nouvelle issue pour l'agent W (protocole D.3).
