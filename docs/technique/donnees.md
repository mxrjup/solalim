# Modèle de données

Source de vérité : `back/prisma/schema.prisma`. Les migrations sont dans `back/prisma/migrations/` (ne jamais en modifier une déjà fusionnée ; suivre le skill `prisma-migration`).

| Modèle | Rôle | Points à connaître |
| --- | --- | --- |
| `User` | Compte | `email` unique ; `globalRole` : `NONE`, `REGIONAL_ADMIN` ou `NATIONAL_ADMIN` ; `active` ; `mustChangePassword` et `temporaryPasswordExpiresAt` pour le mot de passe temporaire ; `deactivatedById` : qui a arrêté le compte |
| `PasswordResetToken` | Mot de passe oublié (V6) | Clé = empreinte SHA-256 du jeton du lien ; le jeton n'est jamais stocké. À usage unique : un jeton utilisé est supprimé. `expiresAt` |
| `Session` | Session de connexion | Clé = empreinte SHA-256 du jeton ; le jeton n'est jamais stocké. `impersonatorId` : session de support (un admin national agit pour un autre compte) |
| `Region` | Les 18 régions | Lignes fixes créées par la migration. `open` et `openedAt` servent au parcours national (option A) |
| `RegionAdmin` | Lien admin régional et région | Un compte `REGIONAL_ADMIN` a au moins une ligne |
| `Commune` | Communes de France | Chargées par `npm run import-communes`. Code INSEE unique, région, position |
| `Network` | Réseau (AMAP, groupement…) | `visible`, `active`, `commune` (obligatoire à la création), position, `imageKey`. `location` est l'ancien texte libre, gardé en lecture |
| `NetworkMembership` | Adhésion d'un compte à un réseau | Un indicateur par rôle : `isBuyer`, `isCandidate`, `isProducer`, `isReferent`, `isRegulator`. C'est un historique : une adhésion se ferme (`validUntil`) et une nouvelle s'ouvre |
| `NetworkSubgroup` | Sous-groupe d'un réseau, souvent un lieu de retrait | Nom unique dans le réseau. Supprimé avec le réseau. Un admin de sous-groupe (`isRegulator`) en a un (`NetworkMembership.subgroupId`) |
| `Delivery` | Commande d'un réseau | `state` : `PREPARATION`, `OPEN`, `ADMINS`, `FROZEN`, `TERMINATED` (lettres A à E de l'app actuelle). `producerId` : producteur lié, vide après l'effacement de son compte. Un réseau qui a des commandes ne se supprime pas. Dates de gel et de distribution |
| `Product` | Produit d'une commande | Prix en centimes, quantités en `Decimal(10,3)`, `quantum` (fraction commandable), `quota` (vide = sans limite), `imageKey`, `position` |
| `Purchase` | Achat d'un membre | Une ligne par produit et par membre (`productId` + `userId` uniques). Une quantité à 0 supprime la ligne. Part avec le compte à son effacement |
| `ProducerProfile` | Fiche d'un producteur | Une par compte : texte nettoyé, `imageKey`, `latitude` et `longitude` |
| `Message` | Message affiché avec les commandes ouvertes | `networkId` vide = message à tout le monde. `authorId` vide après l'effacement du compte |
| `ContentPage` | Page de contenu écrite par l'admin national | `slug` unique. La page « accueil » est le texte d'accueil, la page « mentions-legales » les mentions légales. Texte nettoyé à chaque écriture |
| `JournalEntry` | Journal des actions | `action`, auteur, cible, `details` (JSON). Aucune donnée personnelle dans `details` |

Relations clés : `User` 1-n `NetworkMembership` n-1 `Network` ; `Network` n-1 `Commune` n-1 `Region` ; `User` n-n `Region` par `RegionAdmin` ; `Network` 1-n `Delivery` 1-n `Product` 1-n `Purchase` n-1 `User`.

## Ce qui est éteint dans le MVP
Toutes les tables ci-dessus existent dans le schéma et sont créées par les migrations, même drapeau éteint. Avec `FEATURE_PARITE` éteint, les routes de parité répondent 404 et les écrans de parité sont cachés (voir `api.md`) : ces tables restent vides. Cela concerne les sous-groupes, commandes, produits, achats, messages, fiches de producteurs et pages de contenu. Le journal est écrit drapeau éteint (connexion, comptes, réseaux), mais son écran et sa route (`GET /journal`) sont de parité. Le mot de passe oublié est de parité aussi : `PasswordResetToken` reste vide.

Les modèles de la parité sont décrits dans l'ADR 0008 (et l'ADR 0009 pour le mot de passe oublié).
