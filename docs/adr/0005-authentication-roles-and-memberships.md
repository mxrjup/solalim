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
- **Refus par défaut pour toutes les routes** : une route sans session n'est permise que si elle porte le décorateur explicite `@Public()` (liste et détail des réseaux, `GET /region`, `POST /auth/login`, `POST /auth/logout`). Une route oubliée est donc fermée, en lecture comme en écriture. Sur une route `@Public()`, le garde lit quand même la session si elle existe (un admin connecté voit les réseaux cachés de son périmètre) ; un cookie périmé ou invalide y donne un visiteur, pas un 401 ; un compte avec `mustChangePassword` y est traité en visiteur. La liste `@Public()` comprend aussi `GET /network/map` (T28) et `GET /commune` (T22).
- Les réponses de `/auth/*` et `/user/*` portent `Cache-Control: no-store`. Aucun journal (nginx, back) n'enregistre les corps de réponse. Le `no-store` est posé par le back (un `add_header` dans une `location` de nginx effacerait les en-têtes du niveau serveur). Ordre des gardes : origine, puis session, puis droits. Un `POST` sans `Origin` donne donc 403 avant le 401 : les tests HTTP envoient `Origin`. Le cookie est lu à la main dans `req.headers.cookie` (une fonction de 5 lignes), sans `cookie-parser`.

### 2. Contrôle de l'origine (protection CSRF)

Le cookie est `SameSite=Lax` : un site tiers ne peut pas faire envoyer le cookie par un `POST`. Par défense en plus, un garde global contrôle l'en-tête `Origin` de toute requête `POST`, `PUT`, `PATCH` ou `DELETE` : il doit être égal à `APP_ORIGIN` (nouvelle variable d'environnement, par exemple `https://recette.solalim.example`). Sinon 403 `Invalid origin`. Une écriture **sans** `Origin` est refusée aussi (la SPA l'envoie toujours ; `Origin: null` est refusé par l'égalité). Le back n'active **pas** CORS (pas de `enableCors`) et ne le fera jamais avec `credentials: true` et une origine libre. `APP_ORIGIN` est validée dans `env.ts` (`schéma://hôte[:port]`, sans `/` final), sinon le back ne démarre pas. Ce garde passe avant `multer` : un envoi de fichier refusé n'est pas lu. Pas de jeton CSRF : le front est une SPA qui parle à l'API sur la même origine (nginx).

### 3. Mots de passe : `scrypt` de Node

- `crypto.scrypt` (aucune dépendance native à compiler) avec `N = 65536`, `r = 8`, `p = 2`, sel de 16 octets, clé de 64 octets. C'est un des réglages minimaux de l'OWASP (64 Mio de mémoire). `maxmem` est fixé à 128 Mio. Mesure à faire dans T14 : si le calcul dépasse 250 ms sur la recette, baisser à `N = 32768, r = 8, p = 3`.
- Forme stockée : `scrypt$N$r$p$sel$empreinte` (base64). Les paramètres sont dans la valeur : on peut les durcir plus tard et refaire l'empreinte à la prochaine connexion.
- Comparaison avec `crypto.timingSafeEqual`, après avoir vérifié que les deux longueurs sont égales (une valeur stockée mal formée échoue comme un mauvais mot de passe, sans erreur 500). Pour une adresse inconnue **et pour un compte désactivé**, le back calcule et compare quand même une empreinte avant de répondre : le temps de réponse ne dit ni si le compte existe, ni s'il est désactivé.
- Déni de service : `crypto.scrypt` utilise le pool de threads de libuv (4 par défaut), partagé avec le DNS et les fichiers. Un petit sémaphore limite à **2 calculs scrypt simultanés** ; au-delà, 503 `Server busy` avec `Retry-After: 2`. `UV_THREADPOOL_SIZE=8` est réglé dans les fichiers compose. Mémoire à prévoir pour le conteneur du back : 512 Mio au moins (2 × 64 Mio de scrypt, plus Node).
- Longueur : **12 caractères au moins**, 128 au plus. Aucune autre règle de composition (les recommandations de la CNIL et du NIST la déconseillent). Le mot de passe ne doit pas être égal à l'adresse e-mail. Une liste de mots de passe courants est écartée pour le MVP (voir « Alternatives »).
- Mot de passe temporaire : 16 caractères tirés avec `crypto.randomInt` dans un alphabet sans lettres ambiguës. Le compte porte `mustChangePassword = true` et `temporaryPasswordExpiresAt` (7 jours) : après cette date la connexion et les sessions déjà ouvertes avec ce mot de passe sont refusées (le garde de session vérifie aussi la date) jusqu'à une nouvelle remise (`password-reset`). Le 401 est alors `Temporary password expired`, **renvoyé seulement après vérification du bon mot de passe** : il ne révèle rien à un tiers, et l'écran peut dire « demandez une remise à votre admin ». `POST /auth/password` remet `mustChangePassword = false` et `temporaryPasswordExpiresAt = null`. Tant que `mustChangePassword` est vrai, la seule route permise (après `GET /auth/me` et `POST /auth/logout`) est `POST /auth/password`. Les autres routes répondent 403 `Password change required`.

### 4. Limite d'essais de connexion

`@nestjs/throttler` sur `POST /auth/login` : 5 essais par 15 minutes pour la clé `IP + adresse e-mail`, 30 par 15 minutes par IP seule. **Pas** de limite par adresse e-mail seule : elle compterait aussi les essais du vrai utilisateur et permettrait à un tiers de verrouiller n'importe quel compte dont il connaît l'adresse. Risque accepté : un attaquant qui change d'IP n'est freiné que par les 12 caractères minimum. Et `POST /auth/password` : 5 essais par 15 minutes par compte (une session volée ne sert pas à deviner `currentPassword`). Au-delà : 429 avec `Retry-After`. La clé normalise l'adresse **avant** la validation (texte seulement, `trim`, NFKC, minuscules), et la base a un index unique sur l'adresse normalisée. Un succès ne remet pas le compteur à zéro : cinq connexions réussies en 15 minutes donnent aussi un 429, et un bureau derrière une même IP peut se gêner sur un même compte (le front affiche « Trop d'essais. Attendez un peu »).
- **IP réelle** : nginx envoie `proxy_set_header X-Forwarded-For $remote_addr;` (et non `$proxy_add_x_forwarded_for`, qui garde une valeur envoyée par le client) et le back règle `trust proxy` sur un seul saut. Si l'hébergeur place un proxy devant nginx, `TRUSTED_PROXY` (`.env`) donne son adresse : `nginx/real-ip.conf.template` (module `real_ip`, `real_ip_recursive on`, #385) fait croire `X-Forwarded-For` **seulement** à une requête qui vient de cette adresse, et prend l'adresse la plus à droite qui n'est pas celle du proxy. Sans cela, tous les visiteurs partagent une même IP et une personne peut bloquer tout le monde. La valeur par défaut (`127.0.0.1`) éteint la fonction. À vérifier en recette (`docs/recette.md`, deux réseaux, deux compteurs), et que le port du back n'est **pas publié** hors du réseau Docker (T43, T44) : sinon un `X-Forwarded-For` forgé contourne la limite. Le compteur est en mémoire : il est remis à zéro au redémarrage (acceptable avec une seule instance ; passer à un stockage partagé si on ajoute des instances).

### 5. Création, désactivation et suppression des comptes

- **Pas d'inscription publique dans le MVP** (R8). Un admin crée le compte : le back renvoie le mot de passe temporaire **une seule fois**, dans la réponse. Il n'est jamais écrit dans le journal ni dans les logs.
- **Désactiver** (`active = false`) : le compte ne peut plus se connecter, ses sessions sont supprimées, l'historique reste. Réversible : `User.deactivatedById` garde qui l'a fait, et un compte désactivé par un admin national ne peut être réactivé que par un admin national.
- **Supprimer définitivement** (RGPD, droit à l'effacement) : admin national seulement. Le journal ne contient que des **identifiants**, jamais d'adresse e-mail ni de nom (l'écran du journal résout le nom à l'affichage, et affiche « compte supprimé » quand il n'existe plus). Le back fait, **dans une seule transaction** : `authorId = NULL` sur les entrées écrites par la personne (`onDelete: SetNull`), `details = NULL` sur les entrées dont `targetType = 'User'` et `targetId` est cet id, puis suppression du compte, de ses adhésions, de ses liens de région et de ses sessions. Le journal est purgé après 12 mois. Les sauvegardes gardent la donnée jusqu'à leur expiration (à écrire dans le guide de sauvegarde, tâche #132).
- Garde-fous : on ne se désactive pas et on ne se supprime pas soi-même ; on ne retire pas le dernier admin national actif, que ce soit par désactivation, suppression **ou changement de `globalRole`** (409).
- Premier compte : une commande `npm run create-admin` (T13) demande l'adresse e-mail (argument), génère un mot de passe temporaire (`mustChangePassword = true`) et l'affiche une fois. Aucun mot de passe dans le `.env` de production ni dans le compose de production. Aucun compte par défaut. Le jeu d'essai (`npm run seed`, T13) crée des comptes avec `SEED_PASSWORD` : il **refuse de tourner avec `NODE_ENV=production`**, et `SEED_PASSWORD` n'existe que dans le compose de développement et dans le job de bout en bout (T32, T33a).

### 6. Modèle des rôles : compatible avec l'app actuelle

Deux niveaux.

**Rôle global** (`User.globalRole`) : `NONE`, `REGIONAL_ADMIN` ou `NATIONAL_ADMIN`.
- Un admin régional a **une ou plusieurs régions** : table `RegionAdmin(userId, regionId)`.
- `Region` : les 18 régions fixes, avec le code INSEE.
- La région d'un réseau est **déduite de sa commune** (`Network.communeId` → `Commune.regionId`), comme dans l'app actuelle.

**Adhésion par réseau** (`NetworkMembership`), comme `is_buyer`, `is_candidate`, `is_producer`, `is_staff` et `is_subgroup_staff` de l'app actuelle :
- une ligne par utilisateur, réseau et période : `isBuyer`, `isCandidate`, `isProducer`, `isReferent` (« admin réseau »), `isRegulator` (admin de sous-groupe), `validFrom`, `validUntil` ;
- **rôles cumulables** : plusieurs booléens vrais sur la même ligne ;
- **historisée** : une modification ferme la ligne en cours (`validUntil = maintenant`) et en crée une nouvelle. L'adhésion courante est celle dont `validUntil` est `NULL`. Une modification sans changement n'ouvre pas de nouvelle ligne ; retirer le dernier rôle ferme la ligne sans en rouvrir. Une contrainte unique partielle garantit au plus une ligne courante par utilisateur et réseau ;
- `subgroupId` (facultatif) est ajouté avec les sous-groupes, à l'étape parité (P02). Le MVP n'utilise que `isReferent`.

Le MVP crée des admins nationaux, des admins régionaux et des référents (R8). Les rôles acheteur, candidat, producteur et régulateur existent dans le modèle dès T11, mais aucune route ne les donne avant la parité (P08, `PUT /network/:id/member/:userId`, ADR 0008) : il n'y aura donc pas de migration cassante.

Alternatives pour le modèle : voir « Alternatives écartées ».

### 7. Matrice des droits (R6)

« Périmètre » d'un admin régional = les réseaux dont la commune est dans une de ses régions. Un réseau **sans commune** (les réseaux créés avant T11 n'en ont pas : `communeId` est nullable dans la migration, obligatoire à la création) n'est dans le périmètre d'aucun admin régional : l'admin national le corrige. « Périmètre » d'un référent = les réseaux où il a une adhésion courante avec `isReferent`.

| Action | Visiteur | Référent | Admin régional | Admin national |
|---|---|---|---|---|
| Voir la liste et le détail des réseaux (`visible` et `active`) | oui | oui | oui | oui |
| Voir les réseaux non visibles ou inactifs (404 pour le visiteur) | non | ses réseaux | son périmètre | tous |
| Créer un réseau | non | non | dans ses régions | partout |
| Modifier un réseau | non | ses réseaux : nom, descriptions, image, position, `visible` | son périmètre : tout | tout |
| Changer `active` ou la commune d'un réseau | non | non | son périmètre (la nouvelle commune doit rester dans ses régions) | tout |
| Supprimer un réseau | non | non | son périmètre | tout |
| Lister les comptes | non | non | les référents de son périmètre | tous |
| Créer un compte | non | non | un référent, pour des réseaux de son périmètre | tout rôle |
| Modifier, désactiver, remettre un mot de passe | non | non | les comptes `NONE` qui ont **au moins une** adhésion référent, **toutes** dans son périmètre | tous (sauf soi-même pour la désactivation) |
| Changer `globalRole` ou les régions d'un compte (personne ne change les siens) | non | non | non | oui |
| Supprimer un compte définitivement | non | non | non | oui |
| Changer son propre mot de passe | non | oui | oui | oui |

Règles :
- Sans session : **401**. Écriture hors périmètre sur un réseau **visible et actif** : **403** (la ressource est publique). Lecture **ou écriture** sur un **compte**, ou sur un réseau caché hors périmètre : **404** (on ne révèle pas ce qui existe). Le périmètre d'un réseau caché ou inactif comprend ses référents et ses producteurs liés (adhésion en cours) : un producteur lié lit le réseau et ses commandes. Un compte qui n'a pas le droit de gérer les comptes du tout (visiteur, référent) reçoit **403**.
- Les filtres de lecture des réseaux (`visible` et `active`, périmètre) s'appliquent à `GET /network/page/:page`, à son `total` et à `GET /network/:id`.
- Un admin régional agit seulement sur un compte dont `globalRole = NONE` et qui ont **au moins une** adhésion référent, **toutes** dans son périmètre. Un compte sans aucune adhésion référent (« orphelin ») n'est visible et modifiable que par l'admin national. Un admin régional qui crée un compte doit donner `referentNetworkIds` non vide. Un référent de deux régions ne dépend donc que de l'admin national. `referentNetworkIds` ne touche que les réseaux du périmètre de l'appelant : les autres adhésions restent intactes.
- `globalRole` et `regionIds` ne changent que par un admin national, aussi dans `PUT /user/:id`.
- Un référent qui envoie `active` avec une valeur **différente de l'actuelle** reçoit un **403** `FIELD_NOT_ALLOWED` (une valeur inchangée est acceptée : un formulaire qui renvoie tous les champs passe ; le service refuse le champ, #382). Il peut changer `visible` (inventaire G3 ; `active` est réservé à l'admin, A3). Une nouvelle commune est refusée par un 403 `FORBIDDEN` : la création et le changement de commune vérifient la commune **du corps de la requête** contre les régions de l'appelant.
- Le droit est vérifié **avant** tout envoi d'image vers MinIO (garde ou début de service).
- Les droits se calculent dans un service unique (`PermissionService`), testé par une table rôle × action × région.

### 8. Journalisation

`JournalEntry` : `id`, `createdAt`, `authorId` (nullable), `action`, `targetType`, `targetId`, `details` (JSON, sans donnée personnelle : **jamais d'identifiant de personne** dans `details`, la personne n'apparaît que dans `authorId` et `targetId`, pour que l'effacement RGPD les retrouve toutes). `details` de `USER_CREATED` : `{ globalRole, regions, referentNetworks }` (nombres) ; de `USER_UPDATED` : `{ changed: [noms des champs] }`, sans les valeurs, et aucune ligne si rien ne change. Deux changements en même temps sur un compte (par exemple deux arrêts) : le second reçoit 409 `CONCURRENT_CHANGE`. Un admin national peut reprendre un compte arrêté par un admin régional : une nouvelle ligne `USER_DEACTIVATED` garde l'auteur de la reprise ; un admin régional ne défait que ce qu'un admin régional a fait. Un compte qui disparaît entre la lecture et l'écriture répond 404, un réseau supprimé pendant une création répond 400. Actions écrites par le MVP : `LOGIN_OK`, `LOGIN_FAILED`, `LOGOUT`, `PASSWORD_CHANGED`, `USER_CREATED`, `USER_REGISTERED` (parité), `USER_UPDATED`, `USER_DEACTIVATED`, `USER_ACTIVATED`, `USER_PASSWORD_RESET`, `USER_DELETED`, `NETWORK_CREATED`, `NETWORK_UPDATED`, `NETWORK_DELETED`, et pour l'option A du parcours national `REGION_OPENED`, `REGION_CLOSED`, `REGION_ADMIN_ADDED`, `REGION_ADMIN_REMOVED`, et pour la session de support (section 9) `IMPERSONATION_STARTED`, `IMPERSONATION_ENDED`.
- Une connexion refusée écrit seulement l'identifiant du compte quand il existe (`targetId`). Jamais l'adresse saisie (une faute de frappe pourrait être un mot de passe). Les connexions refusées sur comptes existants sont limitées à 100 par compte et par jour pour que la table ne grossisse pas sans fin. Écart voulu avec T14 (« chaque connexion refusée va dans le journal ») : les tentatives sur adresse inconnue ne sont pas écrites.
- Conservation : 12 mois, puis purge (au démarrage du back, puis une fois par jour avec un `setInterval`).
- Ni mot de passe, ni jeton, ni **adresse IP** dans la base. Les IP restent dans les logs de nginx (durée réglée avec l'hébergeur).
- Les écrans du journal viennent à l'étape parité (P24). Route de lecture (P24, derrière `FEATURE_PARITE`) : `GET /journal`, admin national seulement (sinon 403), réponse `JournalEntryDto[]` (`id`, `createdAt`, `action`, `author` `{ id, firstName, lastName }` ou `null` si le compte est supprimé, `targetType`, `targetId`, `details`) : les 1024 dernières actions, la plus récente d'abord (inventaire A7). `Cache-Control: no-store`.

### 9. Session de support : agir « en tant que » (P31, A6, derrière `FEATURE_PARITE`)

L'app actuelle laisse le super-utilisateur se connecter « en tant que » un autre compte pour le support (`django-impersonate`). Solalim le garde avec plus de limites :

- **Qui** : l'admin national seulement, vers un compte **actif**, qui n'est **pas** admin national, qui n'a **pas** de mot de passe temporaire en attente, et qui n'est pas lui-même. Les autres cas répondent 403 (droit, ou cible admin national), 409 `SELF_ACTION`, 409 `ACCOUNT_DISABLED`, 409 `PASSWORD_CHANGE_PENDING`, 404 (compte inconnu).
- **Comment** : `POST /auth/impersonate/:userId` ferme la session de l'admin, en ouvre une pour le compte cible (`Session.impersonatorId` = l'admin) et remplace le cookie. `POST /auth/impersonate/stop` ferme la session de support et rend une session normale à l'admin, **sans mot de passe** : l'admin est connu par `impersonatorId`. Sans session de support, `stop` répond 409 `NOT_IMPERSONATING`.
- **Lecture seule** : dans une session de support, toute route d'écriture non publique répond 403 `IMPERSONATION_READ_ONLY` (sauf `stop`, marquée `@AllowWhenImpersonating()`). Raison : le journal écrit l'auteur d'une action avec le compte de la session ; une écriture serait inscrite au nom de la personne aidée. Le support se fait en regardant ce que la personne voit. Les routes publiques en écriture (connexion, déconnexion) restent ouvertes : elles finissent la session.
- **Durée** : 1 heure au plus, quoi qu'il arrive (pas de glissement au-delà). La session est refusée (401) dès que l'admin derrière elle est désactivé ou n'est plus admin national. Elle se ferme aussi quand l'admin change son mot de passe, et quand son compte change d'adresse, s'arrête ou reçoit un mot de passe temporaire (même règle que ses autres sessions : sans cela, `stop` rendrait une session admin à un cookie volé). Chaque `stop` consomme la session de support : deux `stop` en même temps ne donnent qu'une session admin. « Impersonate puis stop » ouvre une session admin neuve : son plafond de 7 jours repart.
- **Visible** : `GET /auth/me` et les réponses de ces deux routes portent `impersonatedBy` : `{ id, firstName, lastName }` de l'admin, ou `null`. L'écran affiche un bandeau avec un bouton « Revenir à mon compte ». Le champ n'existe pas dans les réponses de `/user`.
- **Journal** : `IMPERSONATION_STARTED` (auteur = l'admin, cible = le compte) et `IMPERSONATION_ENDED` (même sens). Une déconnexion pendant la session écrit aussi `IMPERSONATION_ENDED` (au nom de l'admin, pas `LOGOUT`). Une session de support qui expire d'elle-même, ou que `login` ou `register` ferment, n'écrit pas de fin (écart connu, noté sur #192).

## Contrat d'API

Format d'erreur : celui de NestJS, `{ "statusCode": 400, "error": "Bad Request", "message": ["name should not be empty"] }`. Pour un 400, `message` est **toujours un tableau** de textes anglais, y compris pour une règle écrite à la main (`["currentPassword is incorrect"]`) ; le front les traduit (T27, `front/src/config/axios.ts`). Les erreurs 401, 403, 409, 429 et 503 que l'écran doit distinguer portent en plus un champ **`code`** stable : `INVALID_ORIGIN`, `FORBIDDEN`, `FIELD_NOT_ALLOWED`, `PASSWORD_CHANGE_REQUIRED`, `TEMP_PASSWORD_EXPIRED`, `SERVER_BUSY`, `LAST_NATIONAL_ADMIN`, `SELF_ACTION`, `EMAIL_TAKEN`, `NETWORK_NAME_TAKEN`. Une action sur **soi-même** (se désactiver, se supprimer, changer son rôle ou ses régions, remettre son mot de passe) répond toujours **409 `SELF_ACTION`**. L'écran traduit par `code` quand il existe, sinon par code d'état. Seul `PASSWORD_CHANGE_REQUIRED` change le parcours (l'écran va à la page de changement de mot de passe). Les textes `message` donnés plus bas sont ceux du contrat. Les listes sont paginées avec **`{ items, total, pageSize }`** (comme `GET /network/page/:page` depuis T25), `pageSize = 10`, pages numérotées à partir de 1. Les dates sont en ISO 8601 UTC. Les DTO de réponse sont construits **champ par champ** (liste blanche, jamais `{ secret, ...reste }`) : un test vérifie qu'aucune réponse de `/auth` ni de `/user` ne contient `scrypt$` ni `passwordHash`.

### Types

```ts
type GlobalRole = 'NONE' | 'REGIONAL_ADMIN' | 'NATIONAL_ADMIN'
type MembershipRole = 'BUYER' | 'CANDIDATE' | 'PRODUCER' | 'REFERENT' | 'REGULATOR'

interface RegionDto { id: number; code: string; name: string; open: boolean; openedAt: string | null }   // code = code INSEE de la région

interface MembershipDto { networkId: number; networkName: string; roles: MembershipRole[]; subgroupId: number | null; validFrom: string }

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
  temporaryPasswordExpiresAt: string | null   // non nul = mot de passe temporaire en attente
}
```

### Textes exacts des erreurs 400

Le front traduit chaque `message` par une règle exacte (`front/src/config/axios.ts`, `RULES`). Les règles sans texte propre ci-dessous donnent le **texte par défaut de class-validator**, avec le nom du champ en tête : `@IsEmail` → `email must be an email` ; `@IsString` → `x must be a string` ; `@IsNotEmpty` → `x should not be empty` ; `@MinLength(n)` → `x must be longer than or equal to n characters` ; `@MaxLength(n)` → `x must be shorter than or equal to n characters` ; `@IsEnum` → `x must be one of the following values: …` ; `@IsArray` → `x must be an array` ; `@IsInt({ each: true })` → `each value in x must be an integer number` ; `@IsInt` → `x must be an integer number` ; champ inconnu → `property x should not exist`. Les règles écrites à la main ont ces textes, que W ajoute à `RULES` :

| Champ | Règle | Texte exact |
|---|---|---|
| `newPassword` | égal à l'adresse e-mail du compte | `newPassword must be different from the email` |
| `newPassword` | égal au mot de passe actuel | `newPassword must be different from the current password` |
| `currentPassword` | faux | `currentPassword is incorrect` |
| `regionIds` | vide ou absent quand `globalRole` est `REGIONAL_ADMIN` | `regionIds should not be empty for a regional admin` |
| `regionIds` | donné quand `globalRole` n'est pas `REGIONAL_ADMIN` | `regionIds must be empty unless the role is regional admin` |
| `referentNetworkIds` | vide ou absent quand un admin régional crée un compte | `referentNetworkIds should not be empty` |
| `q` | moins de 2 caractères | `q must be longer than or equal to 2 characters` |
| `limit` | hors de 1 à 50 | `limit must not be greater than 50` ou `limit must not be less than 1` |
| `scope` | autre valeur que `manage` | `scope must be one of the following values: manage` |
| `regionId` | pas un entier | `regionId must be an integer number` |

### Routes d'authentification (T14, T15)

| Route | Corps | Succès | Erreurs |
|---|---|---|---|
| `POST /auth/login` | `{ email, password }` | 200 `AuthMeDto` + `Set-Cookie` | 400 par champ ; 401 `Invalid credentials` (message unique : compte inconnu, mauvais mot de passe ou compte désactivé) ; 401 `Temporary password expired` (`TEMP_PASSWORD_EXPIRED`, seulement si le mot de passe est le bon) ; 403 `Invalid origin` (`INVALID_ORIGIN`) ; 429 `Too Many Requests` + `Retry-After` ; 503 `Server busy` + `Retry-After` |
| `POST /auth/register` (parité, P04, V4) | `{ email, firstName, lastName, phone?, password }` | 201 `AuthMeDto` + `Set-Cookie` (connexion automatique ; compte sans rôle) | 400 par champ (mot de passe de 12 à 128 caractères, différent de l'adresse ; `globalRole` et tout autre champ refusés) ; 403 `Invalid origin` ; 404 si `FEATURE_PARITE` est éteint (avant tout comptage d'essais) ; 409 `EMAIL_TAKEN` (adresse déjà utilisée, compte actif ou désactivé : même réponse) ; 429 comme le login ; 503 `Server busy`. Prénom et nom remis en forme (« jean-pierre » donne « Jean-Pierre »). Journal : `USER_REGISTERED`. **Limites** : pas de confirmation par e-mail (arrive avec P26, #183) ; le 409 dit qu'une adresse existe (même risque que la création par un admin ; seule la limite de 30 essais par IP freine la recherche d'adresses, car l'adresse change à chaque essai) ; si le journal échoue après la création, le client reçoit 500 et le compte existe (même schéma que le login) |
| `POST /auth/logout` | aucun | 204 + cookie effacé (aussi sans session) | 403 `Invalid origin` |
| `GET /auth/me` | | 200 `AuthMeDto` | 401 `Unauthorized` sans session. Un compte `mustChangePassword` reçoit 200 avec `mustChangePassword: true` |
| `POST /auth/password` | `{ currentPassword, newPassword }` | 204 ; les autres sessions du compte sont supprimées, la session courante reste | 400 par champ (`newPassword` : 12 à 128 caractères, différent de l'adresse e-mail et du mot de passe actuel) ; 400 `["currentPassword is incorrect"]` ; 401 ; 403 `Invalid origin` ; 409 `CONCURRENT_CHANGE` (le compte a changé pendant la vérification, par exemple une réinitialisation par un admin : rien n'est écrit) ; 429 ; 503 |
| `POST /auth/impersonate/:userId` (parité) | aucun | 200 `AuthMeDto` du compte cible (avec `impersonatedBy`) + `Set-Cookie` | 400 `:userId` ; 401 ; 403 (pas admin national, cible admin national, origine, lecture seule) ; 404 ; 409 `SELF_ACTION`, `ACCOUNT_DISABLED`, `PASSWORD_CHANGE_PENDING` |
| `POST /auth/impersonate/stop` (parité) | aucun | 200 `AuthMeDto` de l'admin + `Set-Cookie` | 401 ; 403 origine ; 409 `NOT_IMPERSONATING` |

DTO d'entrée : `email` (`@IsEmail`, 254 caractères au plus, mis en minuscules), `password` et `currentPassword` (`@IsString`, non vides, 128 au plus), `newPassword` (`@IsString`, `@MinLength(12)`, `@MaxLength(128)`).

### Routes des réseaux (T16 protège l'existant ; T22 et T28 ajoutent la commune, la région, la carte)

La forme `{ items, total, pageSize }` de T25 ne change pas. Ce qui change :

```ts
interface CommuneDto { id: number; code: string; name: string; department: string; region: RegionDto }   // code = code INSEE

interface NetworkResponseDto {            // T22 : remplace `location` par la commune
  id: number
  name: string
  description: string | null              // description longue
  shortDescription: string | null
  imageUrl: string
  commune: CommuneDto | null              // null seulement pour un réseau d'avant T11
  latitude: number | null                 // défaut : le centre de la commune
  longitude: number | null
  visible: boolean
  active: boolean
  canEdit: boolean                        // l'appelant peut modifier ce réseau (selon la matrice)
  canDelete: boolean                      // l'appelant peut le supprimer (admin régional du périmètre, admin national)
  createdAt: string
  updatedAt: string
}
```

| Route | Entrée | Succès | Erreurs |
|---|---|---|---|
| `GET /network/page/:page` | requête : `regionId` (facultatif), `q` (facultatif, 100 caractères au plus : mots cherchés dans le nom, la description courte, la commune et le département, sans tenir compte des majuscules ni des accents ; chaque mot doit être trouvé ; `total` compte les réseaux trouvés), `scope=manage` (facultatif, réservé aux admins et référents : seulement les réseaux que l'appelant gère, cachés compris) | 200 `{ items: NetworkResponseDto[], total, pageSize }` ; sans `scope`, visiteurs et connectés voient les réseaux `visible` et `active`, plus leurs réseaux cachés si le garde lit une session | 400 `scope` ou `regionId` invalide ; 401 si `scope=manage` sans session ; un compte connecté sans aucun droit de gestion reçoit **200 avec une liste vide** (`total: 0`) |
| `GET /network/:id` | | 200 `NetworkResponseDto` | 404 `Network not found` (inexistant, ou caché hors périmètre) |
| `GET /network/map` (public, T28) | | 200 `{ id, name, commune, latitude, longitude }[]`, réseaux visibles et actifs avec position | |
| `GET /network/options?q=&limit=20` (T20, T21) | | 200 `{ id, name, commune }[]` limités au périmètre de l'appelant, pour choisir les réseaux d'un référent | 401, 403 |
| `GET /commune?q=&limit=20` (public, T22, `limit` de 1 à 50) | `q` : au moins 2 caractères | 200 `CommuneDto[]` | 400 |
| `GET /region` (public) | | 200 `RegionDto[]` | |
| `POST /network` | multipart : `name`, `description?`, `shortDescription?`, `communeId`, `latitude?`, `longitude?` (ou `plusCode?`, ou `resetPosition?` : centre de la commune ; un seul moyen, sinon 400), `visible`, `active` (texte `"true"` ou `"false"`), `file` (image) | 201 `NetworkResponseDto` | 400 par champ ; 401 ; 403 (commune hors des régions de l'appelant) ; 409 nom déjà pris |
| `PUT /network/:id` | mêmes champs, tous facultatifs sauf `name`, plus `plusCode` (code Plus complet de 8 ou 10 chiffres) et `resetPosition` (`true` : centre de la commune). Un seul moyen à la fois pour la position (`plusCode`, `latitude` avec `longitude`, ou `resetPosition`), sinon 400 (#384) | 200 `NetworkResponseDto` | 400 ; 401 ; 403 `FORBIDDEN` (réseau visible et actif hors périmètre, ou référent qui change la commune) ou `FIELD_NOT_ALLOWED` (référent qui change `active`) ; 404 ; 409 |
| `DELETE /network/:id` | | 204 | 401 ; 403 ; 404 |

T11 ajoute dès maintenant les champs `open` et `openedAt` de `RegionDto`, car l'option A du parcours national (valeur par défaut au 18 janvier) en a besoin ; sans effet tant qu'elle n'est pas choisie. Sans connexion, `GET /network/options` répond 401, `POST`, `PUT` et `DELETE` aussi. Toutes les lectures publiques (`@Public()` et `GET`) ont une limite de 300 requêtes par minute, par IP et par route (`PublicThrottlerGuard`, #386) ; au-delà : 429 avec `Retry-After`. La première valeur, 60 par minute, était trop basse : une école ou un bureau partage une seule IP, et la recherche de commune envoie une requête par pause de frappe. Le compteur est séparé de ceux de la connexion (section 4). Côté NestJS, `GET /network/map` et `GET /network/options` sont déclarées **avant** `GET /network/:id`, sinon `map` passe dans le `ParseIntPipe` et donne un 400. Le 409 « nom déjà pris » d'un réseau porte le `code` `NETWORK_NAME_TAKEN`.

### Routes des comptes (T17)

| Route | Corps | Succès | Erreurs |
|---|---|---|---|
| `GET /user/page/:page` | | 200 `{ items: UserDto[], total, pageSize }` dans le périmètre de l'appelant | 401, 403 (visiteur, référent) |
| `GET /user/:id` | | 200 `UserDto` | 401, 403 (pas de droit de gestion des comptes), 404 `User not found` (inexistant **ou hors périmètre**) |
| `POST /user` | `CreateUserDto` | 201 `{ user: UserDto, temporaryPassword: string }` (le mot de passe n'est renvoyé que cette fois) | 400 par champ, 401, 403, 409 `A user with this email already exists` (`EMAIL_TAKEN`, aussi quand le compte est dans une autre région : l'admin régional ne peut alors rien faire, c'est voulu ; il demande à l'admin national) |
| `PUT /user/:id` | `UpdateUserDto` | 200 `UserDto` | 400 ; 401 ; 403 `Forbidden` (`globalRole` ou `regionIds` par un non-national) ; 409 `You cannot change your own role or regions` (`SELF_ACTION`) ; 404 (hors périmètre) ; 409 `EMAIL_TAKEN` ou `LAST_NATIONAL_ADMIN` |
| `POST /user/:id/deactivate` | aucun | 200 `UserDto` | 401, 403, 404, 409 `You cannot deactivate yourself` (`SELF_ACTION`) ou `The last national admin cannot be removed` (`LAST_NATIONAL_ADMIN`) |
| `POST /user/:id/activate` | aucun | 200 `UserDto` | 401 ; 403 ; 404 ; 403 `Forbidden` si un admin national a désactivé le compte et que l'appelant n'est pas national (`User.deactivatedById`) |
| `POST /user/:id/password-reset` | aucun | 200 `{ temporaryPassword: string, temporaryPasswordExpiresAt: string }` | 401, 403 (aussi pour un admin régional sur un compte arrêté : seul un admin national remet un mot de passe à un compte inactif), 404, 409 `You cannot reset your own password here` (`SELF_ACTION` : on utilise `POST /auth/password`) |
| `DELETE /user/:id` | aucun | 204 | 401, 403 (admin national seulement), 404, 409 (soi-même, dernier admin national) |

```ts
interface CreateUserDto {
  email: string                    // @IsEmail, unique, 254 au plus
  firstName: string                // @IsString, non vide, 100 au plus
  lastName: string                 // idem
  globalRole?: GlobalRole          // défaut NONE ; REGIONAL_ADMIN et NATIONAL_ADMIN : admin national seulement
  regionIds?: number[]             // requis et non vide si globalRole = REGIONAL_ADMIN, interdit sinon (jugé sur l'état après modification ; passer à NONE vide RegionAdmin)
  referentNetworkIds?: number[]    // réseaux où le compte devient référent (dans le périmètre de l'appelant) ; non vide quand c'est un admin régional qui crée
}
type UpdateUserDto = Partial<CreateUserDto>
```

`PUT /user/:id` remplace les valeurs données ; `regionIds` et `referentNetworkIds` remplacent la liste entière (le back ferme les anciennes adhésions et ouvre les nouvelles, voir 6). Un champ inconnu donne un 400 (`property x should not exist`, comme le reste de l'API). Le formulaire de modification précharge `referentNetworkIds` depuis les `memberships` dont `roles` contient `REFERENT`. Changer l'adresse e-mail d'un compte supprime ses sessions.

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

- Nouveaux modèles Prisma (T11) : `User`, `Session`, `Region`, `RegionAdmin`, `Commune`, `NetworkMembership`, `JournalEntry`. Les champs `open` et `openedAt` sur `Region` sont ajoutés dans T11 (sans effet tant que l'option A du parcours national n'est pas retenue, voir `docs/plan/parcours-national-options.md`).
- Nouvelles variables d'environnement (à ajouter dans `env.ts`, `.env.example` et les deux fichiers compose) : `APP_ORIGIN`, `COOKIE_SECURE` (facultative, avec valeur par défaut : `env.ts` n'a aujourd'hui aucune variable facultative, T14 ajoute `@IsOptional`) ; `UV_THREADPOOL_SIZE=8` dans les fichiers compose. Valeurs : `APP_ORIGIN` doit être exactement l'adresse que le navigateur ouvre (`localhost` et `127.0.0.1` sont deux origines). Le job de bout en bout (T32, T33a) utilise le compose de développement (`NODE_ENV=development`, HTTP) ; `e2e:local` sans Docker passe par un proxy `/api` de Vite (T32) pour que le navigateur reste sur une seule origine. T11 ajoute aussi `User.deactivatedById`, `User.mustChangePassword`, `User.temporaryPasswordExpiresAt`, `User.lastLoginAt` et l'index unique sur l'adresse normalisée.
- nginx (`default.conf` **et** `dev.conf`, tâche #129) : `X-Forwarded-For $remote_addr`, et `Strict-Transport-Security` en recette (utile avec un cookie `__Host-`). Le `no-store` est posé par le back.
- Nouvelle dépendance du back : `@nestjs/throttler`. Aucune autre.
- Toute route d'écriture future est refusée tant qu'elle n'a pas de règle de droit explicite.
- La recette doit servir le site en HTTPS (cookie `Secure`) : à vérifier dans T43 et T44.
- Le contrat est figé à la fusion de cet ADR. Un changement ensuite = une nouvelle issue pour l'agent W (protocole D.3).
