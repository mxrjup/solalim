# ADR 0008 : commandes, produits et achats

Date : 2026-12-17. Statut : **proposé** (rédigé par l'agent W pour la tâche P01, #153 ; à valider par l'agent M et Marius). Suite de l'[ADR 0005](0005-authentication-roles-and-memberships.md) (comptes, rôles, adhésions).

## Contexte

L'étape parité reprend les fonctions de l'app actuelle (`docs/heritage/inventaire-existant.md`, sections 3.2 à 3.6). Il faut fixer le modèle de données, les droits et le contrat d'API avant les tâches P02 à P31, pour que le back et le front avancent en parallèle (protocole D.3).

Contraintes :
- Compatible avec l'app actuelle : mêmes notions (sous-groupe, commande en 5 états, produit, achat, message, journal, classement), pour la reprise d'usage et une future migration des données.
- Ne pas reproduire les anomalies de la section 5 de l'inventaire : n° 1 (gel automatique peut-être inactif), n° 3 (un producteur modifie la commande d'un autre), n° 5 (changements d'état par lien GET), n° 8 (réallocation jamais appelée : on garde la règle réelle).
- Peu de dépendances (RGESN), pas de service de plus. Toutes les routes de cet ADR sont derrière le drapeau `FEATURE_PARITE` (P00) : 404 quand il est éteint.
- Rien ici n'élargit le périmètre : la section 4 de l'inventaire (paiement, clôture à l'heure, rappels…) reste hors périmètre.

## Décisions

### 1. Sous-groupes (P02, A10)

- `NetworkSubgroup` : `id`, `networkId`, `name` (unique dans le réseau), `createdAt`. Suppression en cascade avec le réseau.
- `NetworkMembership.subgroupId` (nullable) : le sous-groupe de l'adhésion courante. Il change comme un rôle : la ligne courante est fermée et une autre est ouverte (historique, ADR 0005 §6).
- Un régulateur (`isRegulator`) est rattaché à **un** sous-groupe (`subgroupId` obligatoire si `isRegulator`, contrôle du back, 400).
- Créer, renommer, supprimer un sous-groupe : référent du réseau, admin régional du périmètre, admin national. Écran dédié (P03) : l'app actuelle n'en a pas (seulement l'admin Django).
- Supprimer un sous-groupe qui a encore des adhésions courantes : 409 `SUBGROUP_NOT_EMPTY`.

### 2. Commande (`Delivery`, P10, G5 à G8, P2, P4)

Champs : `id`, `networkId` (`onDelete: Restrict` : un réseau qui a des commandes ne se supprime pas, 409 `NETWORK_NOT_EMPTY` ; il se désactive), `name` (100 caractères au plus), `state`, `producerId` (nullable, `onDelete: SetNull` pour l'effacement RGPD d'un compte), `description` (texte riche, §9), `freezeDate` et `distributionDate` (type `DATE`, sans heure), `createdAt`, `updatedAt`.

États, avec la lettre de l'app actuelle :

| Lettre | État (`DeliveryState`) | Acheteur | Gestionnaire |
|---|---|---|---|
| A | `PREPARATION` | ne voit pas la commande | modifie produits et achats |
| B | `OPEN` | voit, commande, modifie ses achats | modifie produits et achats |
| C | `ADMINS` | voit, ne modifie plus | modifie produits et achats |
| D | `FROZEN` | voit | lit et exporte ; ne modifie ni produits ni achats |
| E | `TERMINATED` | voit dans son historique | archives (§2, suppression d'une commande vide) |

- Changement d'état : `POST /delivery/:id/state`, jamais un GET (anomalie 5). Le gestionnaire passe d'un état à **n'importe quel** autre, comme l'app actuelle. Le producteur suit seulement A → B → D → E (inventaire P4), un pas à la fois ; sinon 403 `FORBIDDEN`.
- Le passage à `FROZEN` remplit `freezeDate` avec la date du jour si elle est vide (G8).
- **Gel automatique** (P25, T1) : chaque nuit à 00 h 10, heure de Paris, les commandes `OPEN` dont `freezeDate` est **avant** aujourd'hui passent en `FROZEN`. Un minuteur dans le back (`FreezeService`, un `setTimeout` replanifié après chaque passage ; une seule instance, comme la purge du journal de l'ADR 0005 §8), rattrapé au démarrage. Le journal reçoit `DELIVERY_STATE_CHANGED` sans auteur, avec `auto: true`. Une tâche à part, avec son test : l'anomalie 1 (deux tâches sous le même identifiant) ne peut pas revenir.
- Création (G5, P2) : vide, nommée « Mois Année » par défaut (« Janvier 2027 ») ; ou par copie (`copyFromId`, P12) d'une commande du même réseau ou d'un autre réseau que l'appelant gère. La copie reprend nom, description et produits, **sans les quotas** et sans les achats ; ce que la requête envoie (nom, description, dates, producteur) l'emporte. Droit sur la source : gestionnaire de son réseau ou producteur lié de cette commande (comme `writable`), donc un producteur ne copie que ses propres commandes (403 sinon, 404 si la commande est cachée) ; `copyFromId` sur un `PUT` : 400. Le producteur qui crée une commande en devient le producteur lié, d'office.
- `producerId` : un compte avec une adhésion courante `isProducer` dans ce réseau, sinon 400. Un producteur ne change jamais le producteur lié (P3).
- Suppression (G10, P8) : seulement une commande **sans achat**, sinon 409 `DELIVERY_NOT_EMPTY`. `POST /network/:id/delivery/delete-empty` supprime toutes les commandes `TERMINATED` sans achat du réseau. Une commande avec achats ne se supprime pas (l'app actuelle demande l'admin Django : on garde cette limite, sans écran).
- Archives : la liste des commandes filtrée sur `TERMINATED` (pas de table à part).
- Contrat fixé par P10 : `GET /network/:id/delivery` ne montre pas la commande en état A à un acheteur ni à un autre producteur ; membre ou gestionnaire seulement (404 sinon), du plus récent au plus ancien, 10 par page. `GET /delivery/:id` ne renvoie pas encore `products` (ajouté par P11) et `purchaseCount` (nombre d'achats de la commande) est calculé par P15, qui ajoute aussi le refus 409 `DELIVERY_NOT_EMPTY` de la suppression et de `delete-empty`. Un `PUT` qui change l'état en même temps qu'un gel répond 409 `DELIVERY_STATE`. `copyFromId` est accepté depuis P12 (ci-dessous). Un producteur qui a l'état A (préparation) sous les yeux ne le voit que pour ses propres commandes. Changer l'état vers `OPEN` d'un réseau inactif : 409 `NETWORK_INACTIVE`. Supprimer un réseau qui a des commandes : 409 `NETWORK_NOT_EMPTY`.

### 3. Produit (`Product`, P11, G6, T4, T7)

Champs : `id`, `deliveryId` (cascade), `name` (100), `priceCents` (prix unitaire **en centimes**, entier ≥ 0), `unit` (20, normalisé), `packageQuantity` (quantité par carton, décimal, nullable), `quota` (décimal, nullable = sans limite), `quantum` (fraction commandable, décimal > 0, défaut 1), `unitWeight` (kg, décimal, nullable), `description` (texte riche, §9), `imageKey` (nullable, comme `Network.imageKey`), `position` (ordre d'affichage, entier).

- Décimaux : `Decimal(10,3)` en base, chaînes `"0.500"` dans le JSON (pas de flottant pour les quantités). Prix en centimes : pas d'erreur d'arrondi dans les totaux.
- Un produit appartient à une seule commande (comme l'app actuelle). L'import (G6) **copie** des produits d'anciennes commandes.
- Modifier les produits : seulement en état A, B ou C (sinon 409 `DELIVERY_STATE`).
- Supprimer un produit qui a des achats : 409 `PRODUCT_HAS_PURCHASES` ; le gestionnaire retire d'abord les achats (G9), ce qui reste visible au journal.
- Une copie (P12, import G6) partage la même `imageKey` : l'objet MinIO n'est supprimé que si plus aucun produit, réseau ou profil ne cite cette clé.
- Contrat fixé par P11 : `GET /delivery/:id` ajoute `products: ProductDto[]` (du premier au dernier, `position` puis `id`). Les droits sont ceux de la commande (§8) : un produit se lit avec la commande, se change par un gestionnaire ou le producteur lié, en état A, B ou C seulement (409 `DELIVERY_STATE`, aussi quand l'état change pendant l'écriture : chaque écriture verrouille d'abord la ligne de la commande avec `SELECT … FOR UPDATE`, donc deux écritures sur une commande se suivent et aucune ne passe dans une commande gelée ; 500 produits au plus par commande, 400 au-delà). `POST /delivery/:id/product` exige `name`, `priceCents` et `unit` ; `PUT /product/:id` change les champs envoyés (`null` vide `packageQuantity`, `quota` et `unitWeight`). Les décimaux se saisissent en texte ou en nombre (« 0,5 » et « 0.5 »), 7 chiffres avant et 3 après la virgule ; `quantum` est au-dessus de 0 (400). Une unité normalisée de plus de 20 caractères : 400. Un poids envoyé (`unitWeight`) l'emporte sur celui que l'unité donne (« 0,5 kg »). `POST /delivery/:id/product/order` prend **tous** les produits de la commande, une fois chacun (400 sinon). `POST /product/:id/image` (champ `image`) remplace l'image ; l'ancien objet est supprimé sauf si un autre produit ou un réseau cite la même clé. Un seul journal : `PRODUCTS_UPDATED` (`targetType = 'Delivery'`, `targetId` = la commande). `remaining` = quota moins la somme des achats (P15), `null` sans quota. Les images des produits supprimés avec leur commande restent dans MinIO (pas de purge pour l'instant).
- **Normalisation des unités** (T4) : une fonction pure du back (`normalize-unit.ts`), qui reprend `models.py:Product._normalize_unit` et ses deux constantes (`UNIT_TRANSLATE_REGEXP`, `UNIT_AUTO_TRANSLATE`), et qui est testée cas par cas. « kilo » → « kg », « unité » → « pièce » ; « 1 kg » → « kg » ; « 0,5 kg » → « 500g » et poids 0,5 (seule une fraction de kilo a un poids) ; « 0,75 l » → « 75cl », « 0,125 l » → « 125ml » ; tout autre montant garde son unité avec un point : « 1500 g » → « 1500g », « 1,5 l » → « 1.5l », « 250 ml » → « 250ml ». Écarts voulus : les espaces sont nettoyés d'abord ; la casse de kg, g, l, cl et ml est sans effet (« 0,5 KG » → « 500g » et poids) ; « 2,0 kg » → « 2kg » (« 2.0kg » là-bas) ; un montant à zéro (« 0 kg », « 0 l ») et un nombre de plus de 7 chiffres ou de plus de 3 décimales restent tels quels ; des orthographes de plus (« kilos », « litre »…) sont reconnues ; l'unité est obligatoire (l'app actuelle met « pièce » si elle manque). P11 avait d'abord écrit la table à partir des exemples de l'inventaire : elle est corrigée par la fonction réelle (PR de suite).
- **Image** (T7) : le front recadre en carré et réduit à 600 × 600 px en JPEG (canvas du navigateur) avant l'envoi : moins de données envoyées (RGESN). Le back garde ses contrôles actuels (type par signature, 5 Mo au plus) et ne retraite pas l'image (pas de dépendance native comme `sharp`).

### 4. Achat (`Purchase`, P15, C6 à C8, G9)

Champs : `id`, `productId` (cascade), `userId` (cascade, effacement RGPD), `quantity` (décimal > 0), `createdAt`, `updatedAt`. Contrainte unique `(productId, userId)` : un achat par produit et par membre.

- L'acheteur doit avoir une adhésion courante `isBuyer` dans le réseau de la commande (quel que soit son autre rôle). Il commande seulement en état `OPEN`.
- `PUT …/purchase/me` reçoit la liste complète voulue par l'acheteur pour cette commande : un produit absent de `items` garde son achat ; quantité `"0"` = suppression.
- Quantité multiple du `quantum`, sinon 400 `quantity must be a multiple of the quantum`. Quantité 0 = suppression de l'achat (C6).
- **Quota : premier arrivé, premier servi** (C7, règle réelle de l'app actuelle, anomalie 8). Chaque écriture d'achats, et chaque baisse de quota, se fait dans une transaction qui verrouille (`SELECT … FOR UPDATE`) d'abord la ligne de la commande (l'état ne change pas pendant l'achat, même par le gel de nuit), puis les lignes des produits **par `id` croissant** (pas d'interblocage entre deux acheteurs). Deux acheteurs en même temps ne dépassent donc pas le quota. La quantité demandée est réduite à ce qui reste (arrondi au quantum inférieur) ; s'il ne reste rien, l'achat est supprimé. La réponse dit, produit par produit, la quantité gardée (`adjusted: true`) : l'écran l'affiche.
- Si un gestionnaire **baisse** un quota sous le total déjà commandé, les achats les plus récents (`updatedAt`) sont réduits puis supprimés jusqu'à tenir dans le quota, comme `set_limit` de l'app actuelle. Chaque réduction va dans le journal.
- Achats des membres (G9) : gestionnaire et producteur lié, en état A, B ou C ; le régulateur ne voit et ne modifie que les membres de **son** sous-groupe.
- **Contrat fixé par P15** (le même verrou et le même calcul de quota servent à tous les écrivains) :
  - `GET /delivery/:id/purchase/me` : ses achats (`MyPurchaseDto[]` : `productId`, `quantity` en texte, `adjusted`), dans tout état que l'appelant voit. `PUT …/me` : état B seulement (409 `DELIVERY_STATE`), 403 `FORBIDDEN` sans adhésion acheteur en cours (même pour un référent ou un producteur), 409 `NETWORK_INACTIVE`. La réponse liste tous les achats de l'appelant ; un achat réduit à rien y figure avec `quantity: "0.000"` et `adjusted: true`.
  - `PUT /delivery/:id/purchase/:userId` (G9) : état A, B ou C ; gestionnaire et producteur lié pour tout acheteur du réseau, régulateur pour les acheteurs de ses sous-groupes (il ne voit pas une commande en état A qui n'est pas la sienne : 404, §8). 404 si le compte n'est pas un acheteur en cours du réseau (ou, pour un régulateur, d'un autre sous-groupe) ; 403 pour tout autre appelant (acheteur simple, autre producteur). Le quota s'applique comme pour l'acheteur.
  - `GET /delivery/:id/purchase?subgroupId=` : `{ users, products, quantities }`. `users` : les acheteurs en cours (comptes actifs), triés par nom, avec leur `subgroupId`, plus ceux qui ont des achats et ont quitté le réseau (grille de toute la commande seulement) ; `quantities` : seulement les cases qui ont un achat. Gestionnaire et producteur lié : tout, `subgroupId` filtre ; régulateur : ses sous-groupes seulement (403 pour un autre `subgroupId`) ; acheteur simple : 403 (il lit ses achats par `…/me`).
  - Corps d'une écriture : `{ items: { productId, quantity }[] }`, 500 lignes au plus, un produit une seule fois. Un `productId` qui n'est pas de la commande : 400 `productId must be a product of this delivery`. Quantité en texte ou en nombre (« 1,5 »), 7 chiffres avant et 3 après la virgule.
  - **Récapitulatif (G11, P18)** : `GET /delivery/:id/purchase/summary?subgroupId=` calcule, sur la grille que l'appelant a le droit de lire (mêmes droits, même filtre `subgroupId`), `products` (tous les produits, dans l'ordre : `quantity`, `packages` = cartons à commander, arrondis au-dessus, `null` sans quantité par carton ; `weightKg`, `null` sans poids ; `amountCents`), `buyers` (tous les acheteurs de la grille : `lines`, `weightKg`, `amountCents`) et `totals`. Quantités et poids en texte à 3 décimales ; montant d'une ligne = prix × quantité, arrondi au centime supérieur à partir de 0,5 (même règle que l'historique, §7) ; le montant et le poids d'un produit sont la somme de ses lignes arrondies, donc les totaux par produit et par acheteur sont égaux ; un produit sans poids compte 0 kg ; les `lines` suivent l'ordre des produits. Les lignes vides sont listées : l'écran les cache (option « produits ou acheteurs vides »). Les exports Excel et PDF (G11, G12) viennent ensuite, voir §10.
  - Un achat n'est jamais à 0 : une contrainte `CHECK (quantity > 0)` de la migration le garantit. Quantité demandée = quantité déjà en base : rien n'est écrit, pas de ligne de journal.
  - Journal : `PURCHASES_UPDATED` (`targetType = 'User'`, `targetId` = l'acheteur, `details` : `deliveryId`, `onBehalf`, `changes` : `{ productId, from, to }[]`) quand au moins un achat change ; `PURCHASE_REDUCED` (même cible, `details` : `deliveryId`, `productId`, `from`, `to`) pour chaque achat réduit ou retiré par une baisse de quota. Le front a des libellés à ajouter.
  - Baisse de quota : dans la transaction de `PUT /product/:id` (la ligne de la commande est déjà verrouillée), les achats les plus récents (`updatedAt` puis `id`) sont réduits au multiple du quantum inférieur, puis retirés, jusqu'à tenir dans le quota.
  - `PUT /product/:id` qui change le `quantum` d'un produit qui a des achats : 409 `PRODUCT_HAS_PURCHASES` (les achats sont des multiples de l'ancien quantum). Le même quantum renvoyé ne compte pas.
  - Un compte qui a quitté le réseau ou qui est désactivé : le gestionnaire et le producteur lié peuvent retirer ses achats par `PUT …/purchase/:userId` avec des quantités toutes à 0 (le quota, le produit et la commande se libèrent) ; toute autre écriture pour lui : 404 ; un régulateur : 404.
  - `lastPurchaseAt` de l'annuaire (réponse `FULL`, gestionnaires) est la date de la dernière modification d'un achat du compte dans une commande du réseau (par lui, par un gestionnaire ou par une baisse de quota ; un achat retiré ne compte plus) ; il reste `null` dans la vue `MEMBER`.
  - Suppression : `DELETE /delivery/:id` verrouille la ligne de la commande, puis compte les achats (409 `DELIVERY_NOT_EMPTY`) ; `DELETE /product/:id` refuse un produit qui a des achats (409 `PRODUCT_HAS_PURCHASES`) ; `delete-empty` ignore les commandes qui ont des achats.

### 5. Messages (`Message`, P22, G15, P7, A5)

Champs : `id`, `networkId` (nullable : `NULL` = message à tout le monde), `authorId` (nullable, `SET NULL` à l'effacement), `title` (100), `text` (280 caractères, texte simple, pas de HTML), `createdAt`, `updatedAt`.

- Message d'un réseau : référent, producteur du réseau, admin régional du périmètre, admin national. Message à tout le monde : admin national seulement.
- Modifier ou supprimer : l'auteur s'il a encore le droit d'écrire dans ce réseau, un gestionnaire du réseau, ou l'admin national.
- Les messages s'affichent avec les commandes ouvertes (C5) : messages généraux et messages de mes réseaux.
- Contrat de `GET /message` (P22, fixé par la PR) : session obligatoire. Sans filtre : messages à tout le monde et messages des réseaux où le compte a une adhésion en cours avec un rôle (acheteur, régulateur, producteur ou référent : un candidat seul n'est pas membre) et qu'il peut voir (un réseau caché ou inactif hors de son périmètre ne donne rien, comme avec `networkId`). Avec `?networkId=N` : messages de ce réseau et messages à tout le monde, réservé aux membres (même définition) et aux gestionnaires du réseau (404 si le réseau n'est pas visible, 403 sinon). Les plus récents d'abord (`createdAt`, puis `id`), 100 au plus (pas de pagination). `POST /message` prend `{ networkId: number | null, title, text }` ; `PUT /message/:id` prend `{ title, text }` (le réseau d'un message ne change jamais). Réponses : `MessageDto` (dates ISO 8601) ; `DELETE` répond 204.

### 6. Journal

On garde `JournalEntry` de l'ADR 0005 §8 (aucune donnée personnelle dans `details`). Actions ajoutées : `SUBGROUP_CREATED`, `SUBGROUP_UPDATED`, `SUBGROUP_DELETED`, `DELIVERY_CREATED`, `DELIVERY_UPDATED`, `DELIVERY_STATE_CHANGED` (`details` : `from`, `to`, `auto` pour le gel de nuit), `DELIVERY_DELETED`, `PRODUCTS_UPDATED`, `PURCHASES_UPDATED` (`targetType = 'User'`, `targetId` = l'acheteur ; `details` : `deliveryId`, `onBehalf`, `changes` = une ligne `{ productId, from, to }` par achat changé, quantités en texte), `PURCHASE_REDUCED` (même cible ; `details` : `deliveryId`, `productId`, `from`, `to`), `MESSAGE_CREATED`, `MESSAGE_UPDATED`, `MESSAGE_DELETED`, `MEMBERSHIP_UPDATED`, `EXPORT_DOWNLOADED` (écrite à chaque téléchargement réussi : Excel, PDF et cartes du récapitulatif avec `targetType = 'Delivery'`, tableau croisé en PDF avec `targetType = 'Network'` ; `details` : `file` seulement, `summary.xlsx`, `summary.pdf`, `cards.pdf` ou `crosstab.pdf` ; rien n'est écrit si le droit est refusé, ni pour le tableau affiché à l'écran ; dans une session de support, `authorId` est l'admin, pas le membre), `PRODUCER_PROFILE_UPDATED` (`targetType = 'User'`, `targetId` = le producteur ; `details` : `changed`, les noms des champs qui changent vraiment (comparés à la base, pas à ce que le formulaire envoie) parmi `description`, `position`, `image`, jamais leur valeur ; écrite par le producteur comme par un autre compte, dans la même transaction que l'écriture), `PAGE_SAVED`, `PAGE_DELETED` (P29, `targetType = 'ContentPage'`). Règle de l'ADR 0005 gardée : une personne (acheteur, producteur lié) n'apparaît que dans `authorId` ou `targetId`, jamais dans `details` (donc pas de `producerId` ni de `userId` dans `details`). Pour les autres actions, `targetType` est le modèle touché (`Delivery`, `Product`, `NetworkSubgroup`, `Message`) et `targetId` son id. Écrans : P24 (les 1024 dernières actions groupées par jour, A7).

### 7. Classement des acheteurs (P21, C10, A8)

- Pas de table : le classement est calculé à la demande (somme de `quantité × prix` des achats des commandes `FROZEN` et `TERMINATED`). Le volume est faible ; une requête SQL suffit. Plus de tâche de nuit (T2) à surveiller : écart voulu avec le texte de P21 (« calcul de nuit »), à confirmer par l'agent M.
- Un acheteur voit **son** rang et son total (C10). La liste complète : admin national seulement (A8). Personne d'autre ne voit les montants des autres.
- **Contrat fixé par P21** : `GET /purchase/history` (C9) : tous les achats de l'appelant, groupés par réseau puis par commande (la commande créée en dernier d'abord, par numéro décroissant ; le réseau de la plus récente en tête), même si le réseau est devenu caché ou inactif ou si le compte n'y est plus membre (ce sont ses propres achats), `{ networks: [{ id, name, deliveries: [{ id, name, state, distributionDate, items: [{ productId, name, unit, priceCents, quantity, totalCents }], totalCents }], totalCents }], totalCents }`. Une commande en état A est écartée (l'acheteur ne la voit pas). Pas de pagination (shortcut : quelques centaines de lignes par an). Le total d'une ligne est `quantité × prix`, arrondi au centime (demi vers le haut) ; les totaux sont des sommes de lignes arrondies.
- `GET /ranking/me` (C10) : `{ rank, totalCents }` ; `rank` vaut `null` et le total 0 tant qu'aucun achat n'est compté (commandes `FROZEN` et `TERMINATED`). Les comptes à égalité partagent le rang (rang SQL `RANK`). Seuls les comptes actifs sont comptés. `GET /ranking?page=` (A8, page 10 000 au plus) : admin national seulement (403 sinon), `{ items: [{ rank, userId, firstName, lastName, totalCents }], total, pageSize: 50 }`, le meilleur d'abord. Calcul à la demande, sans table ni tâche de nuit (T2 : écart voulu, ci-dessus).

### 8. Droits (anomalie 3 corrigée)

« Gestionnaire » d'un réseau = référent du réseau, admin régional du périmètre ou admin national (ADR 0005 §7). « Producteur lié » = `Delivery.producerId` = l'appelant, avec une adhésion courante `isProducer` dans le réseau.

| Action | Acheteur | Régulateur | Producteur | Gestionnaire |
|---|---|---|---|---|
| Voir les commandes B, C, D, E de ses réseaux | oui | oui | oui | oui |
| Voir les commandes A | non | non | les siennes | oui |
| Créer une commande | non | non | oui, liée à lui | oui |
| Modifier commande et produits (A, B, C) | non | non | **les siennes seulement** | oui |
| Changer l'état | non | non | les siennes : A → B → D → E | tout changement |
| Ses propres achats (état B), avec `isBuyer` | oui | oui | oui | oui |
| Achats des membres (A, B, C) | non | son sous-groupe | les siennes | oui |
| Récapitulatifs et exports | ses achats | son sous-groupe | les siennes | oui |
| Supprimer une commande vide | non | non | les siennes | oui |
| Messages du réseau | lire | lire | écrire | écrire |
| Sous-groupes | non | non | non | oui |

- Un producteur qui touche la commande d'un autre producteur reçoit 403 `FORBIDDEN` (test obligatoire dans P10 et P11). Un producteur qui envoie un `producerId` autre que le sien : 403 `FIELD_NOT_ALLOWED`.
- Lecture interdite (commande A pour un acheteur, réseau dont on n'est pas membre) : **404**, comme l'ADR 0005 pour les réseaux cachés.
- Toute écriture passe par POST, PUT ou DELETE (contrôle de l'origine de l'ADR 0005 §2).
- Un réseau inactif (`active = false`) : aucune commande ne s'ouvre, aucun achat ne s'enregistre (409 `NETWORK_INACTIVE`).

### 9. Texte riche (G4, V3, P6, description des commandes et des produits)

- **Stockage** : HTML nettoyé, dans des colonnes `text`. Longueur au plus 20 000 caractères après nettoyage (400 sinon).
- **Nettoyage côté back, à chaque écriture** : `sanitize-html` (2.19.0, pur JavaScript, basé sur `htmlparser2`). Liste blanche : `p`, `br`, `strong`, `em`, `u`, `s`, `h2`, `h3`, `ul`, `ol`, `li`, `blockquote`, `a`. Aucun attribut sauf `href` sur `a` ; schémas `http`, `https`, `mailto` seulement, `allowProtocolRelative: false` (refuse `//site`) ; le back ajoute `rel="noopener noreferrer nofollow"`. Pas de `style`, pas de classe, pas d'image dans le texte (l'image a son champ). Un test donne des charges XSS connues (`<script>`, `onerror`, `javascript:`, SVG, `<iframe>`, entités) et vérifie la sortie.
- **Affichage** : le front affiche ce HTML avec `v-html`, seulement pour ces champs, dans un composant unique (`RichText.vue`). Le HTML vient toujours du back, déjà nettoyé. La CSP de nginx reste stricte (pas de script en ligne).
- **Éditeur** : Tiptap 3 (`@tiptap/vue-3` et `@tiptap/starter-kit`, 3.35.2, licence MIT), limité aux éléments de la liste blanche (le kit de base de Tiptap 3 contient les liens et le souligné : vérifier à l'ajout, pas d'extension en double). Tiptap n'a pas d'interface imposée : la barre d'outils est la nôtre, en vrais `<button>` avec `aria-pressed` et un nom accessible (RGAA 7 et 11). L'éditeur est chargé **à la demande**, seulement sur les pages d'édition (`import()` dynamique) : les pages de lecture ne le téléchargent pas (RGESN). Le poids ajouté est mesuré dans la PR qui l'ajoute.
- Le front ne fait pas confiance à l'éditeur : c'est le back qui nettoie.
- Champs concernés : `Network.description` (G4, V3 : `PUT /network/:id` passe par le même nettoyage dès P02 ; les descriptions déjà en base sont nettoyées par la migration de cette tâche), `Delivery.description`, `Product.description`, et la présentation du producteur (P6, P28 : champ, modèle et route fixés par P28, même nettoyage). Toute donnée reprise de l'app actuelle passe par le même nettoyeur.

### 10. Ce qui reste aux tâches suivantes

- Exports du récapitulatif (G11) : fait en P18, voir §12. Le tableau croisé (G12) : §12 aussi.
- E-mails (C15, G16) : P26 (#183), après le choix du SMTP.
- Recherche de réseau (T5) : P30 (#190).
- Liste des réseaux où l'on est producteur (P1) : `GET /network/page/:page?scope=manage` de l'ADR 0005 inclut (fait en P10, `PermissionService.manageScope`), les réseaux où l'appelant a `isProducer` (changement de contrat noté dans P10).
- Route de lecture du journal (A7) : P24, admin national seulement.

### 11. Fiche producteur (`ProducerProfile`, P28, P6, G17, V2, T6)

- Une ligne par compte (`userId`), créée à la première écriture : `description` (texte riche nettoyé, section 9), `imageKey` (MinIO, comme `Network.imageKey`), `latitude` et `longitude`. Sans ligne, la fiche est vide.
- Un compte est « producteur » s'il a une adhésion en cours avec `isProducer` dans un réseau. Sans cela : 404. L'écriture répond aussi 404 (pas 403) à qui n'a pas le droit, pour ne pas révéler qui est producteur ; un compte arrêté est refusé de même.
- Lecture publique (comme les réseaux) : `GET /producer/:id` et `GET /producer/map`. La carte et la fiche montrent seulement les producteurs actifs d'un réseau visible et actif ; un compte connecté voit aussi les réseaux de son périmètre (`networkScope`) pour `GET /producer/:id` ; `GET /producer/map` est la même pour tous, comme `GET /network/map`. Pas d'e-mail ni de téléphone. **À confirmer avec Sabine (RGPD) avant d'allumer la parité** : le nom et la position d'un producteur sont publics, et la position peut être écrite par un référent ou un admin, pas seulement par le producteur (il peut l'effacer avec `null`). Une position est souvent l'adresse d'une maison : à décider avec Sabine, avec au moins un journal des écritures faites par un autre compte.
- Écriture : le producteur lui-même, ou celui qui peut modifier un de ses réseaux (référent, admin régional du réseau, admin national : `assertNetwork(…, 'edit')`). Chaque écriture est dans le journal (`PRODUCER_PROFILE_UPDATED`, section 6) : une position est souvent l'adresse d'une maison, le journal dit qui l'a écrite.
- Position : soit `plusCode`, soit `latitude` avec `longitude`, jamais les deux ; `null` efface. Le Plus Code est un code complet de 8 ou 10 chiffres (`8FW4V75V+8Q`) ; le centre de la zone est écrit. Pas de code court (il faut un lieu de référence) ni d'11e chiffre (shortcut).
- Effacement RGPD d'un compte : la fiche part en cascade, et son image est supprimée tout de suite si aucun réseau, produit ou autre fiche ne cite la même clé (`ImagePurgeService.removeIfOrphan`, #394).
- Purge des images orphelines (#394) : `back/src/minio/image-purge.service.ts`, dans le processus du back comme le gel de nuit, une fois par jour (la première fois 10 minutes après le démarrage). Elle supprime les objets du seau que ni `Network.imageKey`, ni `Product.imageKey`, ni `ProducerProfile.imageKey` ne citent, et qui ont plus de 24 h (un envoi peut être en cours). Une panne du stockage ou de la base est écrite dans les logs et n'arrête pas le back ; un objet non supprimé est repris le lendemain. L'image du jeu d'essai (`seed-placeholder.png`) reste tant qu'un réseau la cite. Garde-fous (la purge ne sait pas si la base est la bonne, donc elle limite les dégâts) : elle refuse de tourner si la base ne cite aucune image alors que le seau en contient, ou si moins de la moitié des clés citées par la base existent dans le seau (mauvaise base, remise à zéro, jeu d'essai sur un vrai seau ; la clé `seed-placeholder.png` ne compte pas, car le jeu d'essai la cite et l'envoie lui-même) ; elle supprime au plus 5 objets par passage (`MAX_PER_RUN`), un vrai retard se vide donc en quelques jours et un journal d'avertissement le dit. **Limite connue** : une vieille sauvegarde restaurée (ses clés existent encore) n'est pas vue comme suspecte ; elle fait perdre au plus 5 images récentes par jour jusqu'à ce que la bonne base revienne. Avant de restaurer une sauvegarde, arrêter le back ou copier le seau. Elle relit les citations juste avant chaque suppression (une copie de produit qui partage la clé). Le seau `MINIO_BUCKET` est dédié aux images : la purge le lit en entier, ne jamais le partager. shortcut : une seule instance du back ; avec plusieurs, chacune lance la purge (sans danger, la suppression est idempotente) ; le seau est lu en entier (quelques milliers d'objets au plus).
- Description par défaut des commandes (P6) : le front lit la fiche et la propose ; l'API des commandes ne change pas.
- Image : `POST /producer/:id/image`, mêmes règles que celle d'un produit (signature, 5 Mo, déjà réduite par le front). L'ancien objet est supprimé s'il n'est plus cité par un réseau ni par une fiche. Les `removeImage` du producteur et du produit comptent aussi les produits ; celui du réseau ne compte rien (aucune clé n'est partagée avec un réseau aujourd'hui).

### 12. Exports du récapitulatif (G11, P18)

- Trois fichiers, mêmes droits et même filtre `subgroupId` que `/summary` : `summary.xlsx` (Excel), `summary.pdf` (tableau par produit puis par acheteur), `cards.pdf` (une carte par acheteur, à imprimer). Nom : `commande-<id>-recapitulatif.xlsx`, `…pdf`, `commande-<id>-cartes.pdf`.
- Bibliothèques (pur JavaScript, peu de dépendances) : `pdfkit` pour les PDF (polices Helvetica intégrées, accents et € corrects) et `fflate` (déjà tirée par `pdfkit`) pour le zip d'un `.xlsx` écrit à la main (une feuille, `src/delivery/summary-xlsx.ts`). Choix écarté : `exceljs` (21 Mo, dépendances anciennes) et `pdfmake` (12 Mo, pose `pdfkit` de toute façon).
- Excel : produits en lignes, acheteurs en colonnes. Les quantités et les montants sont des formules (`SUM`, `SUMPRODUCT(ROUND(prix × quantités, 2))` : une ligne est arrondie au centime avant la somme, comme dans l'app) ; le résultat est aussi écrit dans la cellule, et `fullCalcOnLoad` force le calcul à l'ouverture. Cartons et poids sont des valeurs. Contrôlé avec LibreOffice : le total recalculé est celui de l'API.
- Option `?empty=true` (comme la case de l'écran) : garde les produits et les acheteurs sans achat ; par défaut ils sont omis. Un fichier limité à des sous-groupes (régulateur, ou `subgroupId`) porte « (extrait : sous-groupes) » dans son titre et `-extrait` dans son nom. Une carte est pleine largeur, pas une grille de cartes ; elle tient 40 lignes au plus (un achat plus long passe sur une carte « 2/2 »). Les noms trop longs sont coupés par « … » ; sur une carte, la quantité a sa propre colonne et reste lisible. Les PDF utilisent Helvetica (jeu WinAnsi) : les lettres hors Latin-1 (ł, ő, cyrillique…) manquent, l'Excel les garde ; police embarquée si un cas réel apparaît. Aucune limite du nombre d'acheteurs (les fichiers sont faits en mémoire, droits de gestion requis) ; une limite ou un throttle si la taille des réseaux grandit.
- Tableau croisé (G12) : `GET /network/:id/crosstab?state=OPEN,FROZEN&page=1` donne une page de commandes de la liste (10 au plus, la plus récente d'abord, mêmes filtres que `GET /network/:id/delivery`) et, par acheteur, un montant par commande (`null` sans achat) et un total ; `totals` donne la somme de chaque colonne. Les droits sont ceux du récapitulatif de chaque commande : un gestionnaire voit tout, un régulateur ses sous-groupes, un producteur ses commandes ; une commande que l'appelant ne peut pas lire est absente des colonnes, et 403 si aucune n'est lisible ; 404 hors du réseau. Le PDF (`/crosstab/pdf`, `Cache-Control: no-store`) nomme les colonnes « n° <id> » avec une légende. Un acheteur qui a quitté le réseau mais garde des achats est listé, comme dans la grille. shortcut : la pagination se fait avant le tri des droits (un producteur ou un régulateur sans droit sur les 10 commandes d'une page reçoit 403 et `total` compte des commandes illisibles ; le front peut passer `scope=mine` pour un producteur) ; le PDF ne contient que la page demandée, en paysage, avec l'en-tête répétée à chaque page ; la page est lue commande par commande (4 requêtes chacune, 10 commandes au plus) ; une seule requête groupée si la page devient lente. Le PDF titre « Réseau <id> » (pas de nom de réseau dans la liste des commandes).
- Les fichiers contiennent des noms de personnes : `Cache-Control: no-store`.


## Contrat d'API

Mêmes règles que l'ADR 0005 : erreurs NestJS avec `code` stable pour 403 et 409, listes paginées `{ items, total, pageSize }`, dates ISO 8601 UTC, DTO construits champ par champ. Dates sans heure (`freezeDate`, `distributionDate`) : chaîne `AAAA-MM-JJ`. Toutes les routes répondent 404 quand `FEATURE_PARITE` est éteint.

### Types

```ts
type DeliveryState = 'PREPARATION' | 'OPEN' | 'ADMINS' | 'FROZEN' | 'TERMINATED'
type Decimal = string            // "0.500" : jamais de nombre flottant pour une quantité

interface SubgroupDto { id: number; networkId: number; name: string }

interface DeliveryDto {
  id: number
  networkId: number
  name: string
  state: DeliveryState
  producer: { id: number; firstName: string; lastName: string } | null
  description: string            // HTML nettoyé
  freezeDate: string | null      // AAAA-MM-JJ
  distributionDate: string | null
  purchaseCount: number          // 0 = « sans achat » (G1)
}

interface ProductDto {
  id: number
  name: string
  priceCents: number
  unit: string
  packageQuantity: Decimal | null
  quota: Decimal | null
  quantum: Decimal
  unitWeight: Decimal | null
  description: string
  imageUrl: string | null
  position: number
  remaining: Decimal | null      // quota - total commandé ; null sans quota (« épuisé » si "0.000")
}

interface MyPurchaseDto { productId: number; quantity: Decimal; adjusted: boolean }

interface MessageDto { id: number; networkId: number | null; title: string; text: string; authorId: number | null; createdAt: string; updatedAt: string }
```

### Routes

| Route | Tâche | Qui | Réponse |
|---|---|---|---|
| `GET /network/:id/subgroup` | P02 | membre, gestionnaire | `SubgroupDto[]` |
| `POST /network/:id/subgroup`, `PUT /subgroup/:id`, `DELETE /subgroup/:id` | P02 | gestionnaire | `SubgroupDto` / 204 ; 409 `SUBGROUP_NOT_EMPTY` |
| `POST /network/:id/candidacy` | P04 (C2) | compte connecté | `{ status: 'CANDIDATE' \| 'MEMBER' }` : `MEMBER` si le réseau a `autoValidate` et que le compte est acheteur dans un autre réseau (adhésion en cours) ; « acheteur dans un autre réseau » = tout rôle acheteur en cours ailleurs, même dans un réseau caché ou inactif ou posé par un admin (choix voulu : la règle C2 demande seulement d'avoir déjà été accepté) ; une candidature déjà en attente le reste après l'activation du réglage ; 409 `ALREADY_MEMBER` ; déjà candidat : `CANDIDATE`, rien d'écrit. Pas d'e-mail avant P26 |
| `DELETE /network/:id/candidacy` | P04 (C3) | compte connecté | 204 ; 404 sans candidature en attente ; possible aussi si le réseau est devenu caché |
| `POST /network/:id/leave` | P04 (C4) | compte connecté | 204 : met fin aux rôles acheteur, candidat et régulateur et au sous-groupe (référent et producteur restent) ; possible aussi si le réseau est devenu caché ; 404 si aucun des trois |
| `GET /candidacy` | P04 (G2) | tout compte connecté | `PendingCandidacyDto[]` : candidatures en attente des réseaux gérés (référent : les siens ; admin régional : sa région ; national : tous), 200 au plus, les plus anciennes d'abord (les suivantes apparaissent quand elles sont traitées ; pas de pagination tant qu'un réseau n'en a pas autant), comptes actifs seulement |
| `PUT /network/:id/candidacy/:userId` | P04 (G2) | gestionnaire | corps `{ accept: boolean }` ; 204 ; accepter = acheteur, refuser = fin de la candidature ; 404 sans candidature ou si le compte est arrêté ; 403 `SELF_ACTION` pour sa propre candidature |
| `PUT /network/:id/validation` | P04 (G3) | gestionnaire | corps `{ autoValidate: boolean }` ; 204 ; journal `NETWORK_UPDATED` seulement si la valeur change |
| `GET /network/:id/member` | P08 | gestionnaire | `MemberDto[]` : `userId`, `firstName`, `lastName`, `email`, `phone`, `active`, `roles`, `subgroupId`, `validFrom` (adhésions courantes). E-mail et téléphone vont au référent parce que G13 donne la liste complète à l'admin réseau pour joindre ses membres ; l'écran peut n'en montrer qu'une partie (minimisation RGPD) |
| `PUT /network/:id/member/:userId` | P08 | gestionnaire | corps : `isBuyer`, `isCandidate`, `isProducer`, `isReferent`, `isRegulator`, `subgroupId` (tous facultatifs : l'absent garde sa valeur, `null` sur un rôle donne 400, `subgroupId: null` quitte le sous-groupe). Ferme la ligne courante et en ouvre une autre ; rien n'est écrit sans changement ; tous les rôles à faux = l'adhésion se termine (réponse `roles: []`, `validFrom: null`). 400 si régulateur sans `subgroupId` ou sous-groupe d'un autre réseau ; 409 `CONCURRENT_CHANGE`. Hors admin national, la cible doit déjà être membre du réseau (sinon 404, car la réponse donne ses données) et être active, sans rôle global (sinon 403) ; les autres rejoignent par candidature (P04). Hors admin national, un compte ne peut pas se donner ou se retirer le rôle acheteur ou candidat lui-même (403 `SELF_ACTION`). Journal `MEMBERSHIP_UPDATED` (`details` : `networkId`, noms des champs changés) |
| `GET /network/:id/directory?subgroupId=` | P23 | membre, gestionnaire | `{ scope, entries }`. `FULL` (gestionnaire) : toutes les adhésions courantes, avec tous les rôles ; `subgroupId` filtre (G14). `MEMBER` : référents et producteurs du réseau, régulateurs de son sous-groupe, comptes actifs, seulement ces trois rôles ; un régulateur d'un autre sous-groupe n'a pas le rôle `REGULATOR`, et `subgroupId` n'est donné que s'il est celui de l'appelant, sinon `null` (C14) ; `subgroupId` de la requête ignoré. E-mail et téléphone vont aux membres parce que C14 sert à joindre les responsables ; à confirmer avec Sabine (RGPD : seulement des responsables, jamais les acheteurs entre eux). Un candidat qui est aussi acheteur est un membre. Candidat ou étranger au réseau : 403 `FORBIDDEN`. Entrée : `userId`, `firstName`, `lastName`, `email`, `phone`, `active`, `roles`, `subgroupId`, `lastPurchaseAt` (toujours `null` jusqu'à P15 : le champ est là pour que l'écran ne change pas). |
| `GET /network/:id/delivery?state=OPEN,ADMINS&scope=mine&page=1` | P10, P1 | selon §8 | page de `DeliveryDto` ; `scope=mine` (seule valeur) ne garde que les commandes dont l'appelant est le producteur ; autre valeur : 400 |
| `GET /delivery/:id` | P10 | selon §8 | `DeliveryDto` et `products: ProductDto[]` |
| `POST /network/:id/delivery` `{ name?, producerId?, freezeDate?, distributionDate?, description?, copyFromId? }` | P10, P12 | producteur, gestionnaire | 201 `DeliveryDto` |
| `PUT /delivery/:id` `{ name?, producerId?, freezeDate?, distributionDate?, description? }` | P10 | selon §8 | `DeliveryDto` ; 409 `DELIVERY_STATE` |
| `POST /delivery/:id/state` `{ state }` | P10 | selon §8 | `DeliveryDto` ; 403 `FORBIDDEN` |
| `DELETE /delivery/:id` | P10 | selon §8 | 204 ; 409 `DELIVERY_NOT_EMPTY` |
| `POST /network/:id/delivery/delete-empty` | P20 | gestionnaire ; producteur : ses commandes seulement | `{ deleted: number }` |
| `POST /delivery/:id/product`, `PUT /product/:id`, `DELETE /product/:id` | P11 | selon §8 | `ProductDto` / 204 ; 409 `DELIVERY_STATE` |
| `POST /delivery/:id/product/order` `{ productIds: number[] }` | P11 | selon §8 | `ProductDto[]` |
| `POST /delivery/:id/product/import` `{ productIds: number[] }` | P12 | selon §8, et gestionnaire ou producteur lié de la commande de chaque produit source | 201 `ProductDto[]` (copies, sans quota, image partagée, après les produits présents, dans l'ordre demandé) ; 403 si la commande source est visible mais pas à lui ; 404 si un produit est inconnu ou caché ; 400 pour une liste vide ou au-delà de 500 produits ; 409 `DELIVERY_STATE` |
| `POST /product/:id/image` (multipart, champ `image`) | P11 | selon §8 | `ProductDto` |
| `GET /delivery/:id/purchase/me` | P15 | acheteur | `MyPurchaseDto[]` |
| `PUT /delivery/:id/purchase/me` `{ items: { productId, quantity }[] }` | P15 | acheteur, état B | `MyPurchaseDto[]` ; 409 `DELIVERY_STATE` |
| `GET /delivery/:id/purchase?subgroupId=` | P15 | selon §8 | grille `{ users, products, quantities }` |
| `GET /delivery/:id/purchase/summary?subgroupId=` | P18 | selon §8 (comme la grille) | `PurchaseSummaryDto` : `products`, `buyers`, `totals` (G11) |
| `PUT /delivery/:id/purchase/:userId` `{ items }` | P15 | selon §8 | `MyPurchaseDto[]` |
| `GET /purchase/history` | P21 | connecté | ses achats par réseau et par commande, avec totaux (C9) |
| `GET /ranking/me`, `GET /ranking` | P21 | connecté / admin national | `{ rank, totalCents }` / page |
| `GET /producer/map` | P28 (V2) | public | `ProducerMapPointDto[]` : `id`, `firstName`, `lastName`, `imageUrl`, `latitude`, `longitude`, `networks` |
| `GET /producer/:id` | P28 (P6) | public (réseaux visibles) | `ProducerDto` : `id`, `firstName`, `lastName`, `description`, `imageUrl`, `latitude`, `longitude`, `networks` ; 404 |
| `PUT /producer/:id/profile` `{ description?, plusCode?, latitude?, longitude? }` | P28 (P6, G17, T6) | selon §11 | `ProducerDto` ; 400 position ; 404 (aussi sans droit) |
| `POST /producer/:id/image` (multipart, champ `image`) | P28 | selon §11 | `ProducerDto` |
| `GET /message`, `POST /message`, `PUT /message/:id`, `DELETE /message/:id` | P22 | selon §5 | `MessageDto` |
| `GET /delivery/:id/purchase/summary.xlsx`, `summary.pdf`, `cards.pdf` (même `subgroupId`) | P18 | selon §8 (comme la grille) | fichier à télécharger (`Content-Disposition: attachment`, `Cache-Control: no-store`) |
| `GET /network/:id/crosstab?state=&page=` et `/network/:id/crosstab/pdf` | P18 | selon §8, commande par commande | `CrosstabDto` (G12) ; PDF à télécharger |

Nouveaux `code` d'erreur : `DELIVERY_STATE`, `DELIVERY_NOT_EMPTY`, `PRODUCT_HAS_PURCHASES`, `SUBGROUP_NOT_EMPTY`, `SUBGROUP_NAME_TAKEN` (409, nom déjà pris dans le réseau), `NETWORK_INACTIVE`, `NETWORK_NOT_EMPTY`. Nouveaux textes 400 (à ajouter aux `RULES` du front) : `quantity must be a multiple of the quantum`, `productId must be a product of this delivery`, `items must name each product once`, `producerId must be a producer of this network`, `subgroupId is required for a regulator`, `subgroupId must be a subgroup of this network` ; pour la longueur d'un texte riche, le texte par défaut de `@MaxLength`, avec le nom du champ (`description must be shorter than or equal to 20000 characters`), contrôlé après nettoyage.

`MembershipDto` (ADR 0005) gagne `subgroupId: number | null` à P02 : changement de contrat, donc une issue pour l'agent W à ce moment (D.3).

Formes laissées à la tâche qui crée la route, écrites dans sa PR avant l'écran : grille des achats (P15), historique (P21), page du classement (P21), filtres de `GET /message` (P22), corps des routes produit (P11).

## Alternatives écartées

- **Une table par état ou un statut libre** : l'app actuelle a 5 états fixes. Une énumération garde la même logique et se teste mieux.
- **Prix en flottant** : erreurs d'arrondi dans les totaux et les exports. Centimes entiers et décimaux en base.
- **Réallocation équitable des quotas** (`allocate`) : elle existe dans le code actuel mais n'est jamais appelée (anomalie 8). La règle réelle est « premier arrivé, premier servi ». Changer de règle serait une nouveauté (étape 3).
- **Classement stocké (table `Bestof`) recalculé chaque nuit** : une tâche de plus et une donnée en double. Le calcul à la demande suffit au volume de Solalim.
- **Markdown au lieu de HTML** : la syntaxe gêne un public peu à l'aise avec l'informatique, et l'app actuelle stocke du HTML (future reprise des données).
- **Quill, CKEditor, TinyMCE** : interface imposée, plus difficile à rendre conforme au RGAA ; CKEditor et TinyMCE ont des licences ou des offres payantes pour une partie des fonctions. Tiptap laisse écrire notre propre barre d'outils.
- **DOMPurify avec `jsdom` côté back** : `jsdom` est une dépendance lourde pour le back. `sanitize-html` suffit avec une liste blanche courte.
- **Nettoyage seulement dans le front** : contournable par un appel direct à l'API. Le back nettoie toujours.
- **Traitement de l'image par `sharp` dans le back** : binaire natif à construire dans l'image Docker. La réduction dans le navigateur suffit ; le back garde ses contrôles.

## Conséquences

- Nouveaux modèles Prisma : `NetworkSubgroup` (P02), `Delivery`, `Product` (P10, P11), `Purchase` (P15), `Message` (P22) ; `NetworkMembership.subgroupId` (P02). Une seule PR `schema` ouverte à la fois (D.2 règle 4).
- Nouvelles dépendances : back `sanitize-html` ; front `@tiptap/vue-3`, `@tiptap/starter-kit` (chargées à la demande). Aucune autre.
- Le back gagne une deuxième tâche de nuit (gel, P25), dans le même style que la purge du journal.
- Le contrat est figé à la fusion de cet ADR. Un changement ensuite = une nouvelle issue pour l'autre agent (protocole D.3).
