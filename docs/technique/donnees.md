# Modèle de données

Source de vérité : `back/prisma/schema.prisma`. Les migrations sont dans `back/prisma/migrations/` (ne jamais en modifier une déjà fusionnée ; suivre le skill `prisma-migration`).

| Modèle | Rôle | Points à connaître |
| --- | --- | --- |
| `User` | Compte | `email` unique ; `globalRole` : `NONE`, `REGIONAL_ADMIN` ou `NATIONAL_ADMIN` ; `active` ; `mustChangePassword` et `temporaryPasswordExpiresAt` pour le mot de passe temporaire ; `deactivatedById` : qui a arrêté le compte |
| `Session` | Session de connexion | Clé = empreinte SHA-256 du jeton ; le jeton n'est jamais stocké |
| `Region` | Les 18 régions | Lignes fixes créées par la migration. `open` et `openedAt` servent au parcours national (option A) |
| `RegionAdmin` | Lien admin régional et région | Un compte `REGIONAL_ADMIN` a au moins une ligne |
| `Commune` | Communes de France | Chargées par `npm run import-communes`. Code INSEE unique, région, position |
| `Network` | Réseau (AMAP, groupement…) | `visible`, `active`, `commune` (obligatoire à la création), position, `imageKey`. `location` est l'ancien texte libre, gardé en lecture |
| `NetworkMembership` | Adhésion d'un compte à un réseau | Un indicateur par rôle : `isBuyer`, `isCandidate`, `isProducer`, `isReferent`, `isRegulator`. C'est un historique : une adhésion se ferme (`validUntil`) et une nouvelle s'ouvre |
| `JournalEntry` | Journal des actions | `action`, auteur, cible, `details` (JSON). Aucune donnée personnelle dans `details` |

Relations clés : `User` 1-n `NetworkMembership` n-1 `Network` ; `Network` n-1 `Commune` n-1 `Region` ; `User` n-n `Region` par `RegionAdmin`.

Les modèles de la parité (commandes, produits, achats…) sont décrits dans l'ADR 0008 et ne sont pas encore dans le schéma.
