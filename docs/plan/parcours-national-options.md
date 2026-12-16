# Parcours national : trois options

Tâche T08 du plan. But : aider Sabine Delcourt à choisir le premier parcours de gestion nationale du MVP (lettre de mission : « un premier parcours fonctionnel de gestion nationale, défini conjointement avec le demandeur »).

Calendrier (plan, R25) : options envoyées le 18 déc, choix au plus tard le 11 jan. Sans réponse le 18 jan, nous faisons l'option A. Le parcours est livré le 8 fév (jalon J3).

## Ce qui existe déjà dans le MVP, quelle que soit l'option

Ces fonctions sont déjà prévues (tâches T10 à T33c). Le parcours national s'ajoute à elles.

- Connexion, trois rôles : admin national, admin régional (une ou plusieurs régions), référent de réseau.
- Comptes créés par un admin, avec un mot de passe temporaire. Désactivation et suppression.
- Réseaux : créer, modifier, supprimer, rattacher à une commune (la région est déduite), rendre visible ou non, actif ou non.
- Carte des réseaux, avec une liste accessible à côté.
- Droits : le national voit et gère tout ; le régional gère ses régions ; le référent modifie ses réseaux.

Il n'y a pas encore de commandes, de produits ni d'acheteurs dans le MVP (étape 2, parité). Un parcours qui s'appuie sur ces données n'est donc pas possible avant le 12 février.

## Option A : ouvrir et piloter une région (défaut)

**Pour qui** : l'admin national (par exemple la Fédération des CIVAM ou le CIVAM Occitanie).

**Idée** : Solalim marche aujourd'hui en Occitanie. L'option A prépare l'ouverture à d'autres régions : l'admin national ouvre une région, lui donne un ou plusieurs admins régionaux, puis suit son activité.

**Étapes**

1. L'admin national ouvre la page « Régions » : les 18 régions, avec pour chacune son état (ouverte ou fermée), le nombre de réseaux, de référents et d'admins régionaux.
2. Il ouvre une région fermée (par exemple Bretagne).
3. Il nomme un admin régional : il choisit un compte existant ou en crée un.
4. L'admin régional se connecte, voit seulement sa région et crée ses premiers réseaux et référents.
5. L'admin national suit la région sur sa page de détail : réseaux, référents, admins, dernières actions.
6. Si besoin, il retire un admin régional ou ferme la région. Chaque action est écrite dans le journal.

**Écrans** (3) : liste des régions ; détail d'une région ; fenêtre « nommer un admin régional ».

**Données** : `Region` gagne un champ « ouverte » (booléen, et la date d'ouverture). `RegionAdmin` et `JournalEntry` existent déjà dans T11. Pas d'autre table.

**Effort** : environ 6 jours d'agents, déjà prévus au plan (T45 spécification, puis T46 à T50 : API lecture, API écriture, écrans lecture, écrans écriture, tests e2e).

**Risques**

- Règle à fixer avec Sabine : que devient une région fermée qui a déjà des réseaux ? Proposition : on ne peut pas fermer une région qui a un réseau actif.
- Démo : une seule région est réelle aujourd'hui. Le jeu d'essai (3 régions actives) sert pour la démo.
- Le choix de Sabine arrive après T11 (24 déc). Comme A est l'option par défaut, nous proposons d'ajouter le champ « ouverte » dès T11. Sinon, T46 ajoute une petite migration.

**Lien avec le backlog V2.4** : « Déploiement de la plateforme décentralisé par région » (super-admins, nice to have) et « Panel de modération » (super-admins).

## Option B : tableau de bord national

**Pour qui** : l'admin national, et l'admin régional pour ses régions.

**Idée** : une vue d'ensemble, en lecture seule, pour savoir où en est le réseau national.

**Étapes**

1. L'admin national ouvre le « Tableau de bord ».
2. Il voit des chiffres clés : réseaux actifs, réseaux visibles, référents, comptes jamais connectés (lus dans le journal), réseaux sans référent.
3. Il filtre par région, puis ouvre la liste des réseaux qui demandent une action (par exemple : sans référent, non visible, inactif).
4. Il télécharge la liste en CSV.

**Écrans** (2) : tableau de bord (chiffres et tableau, pas de graphique obligatoire) ; liste filtrée des réseaux « à traiter ».

**Données** : aucune nouvelle table. Lecture de `Network`, `NetworkMembership`, `User` et `JournalEntry` (les connexions y sont écrites par T14).

**Effort** : environ 4 jours d'agents (une API de lecture, deux écrans, un export, des tests e2e).

**Risques**

- Avant la parité, il n'y a ni commandes ni achats. Les chiffres restent pauvres (réseaux et comptes seulement). La valeur pour Sabine est plus faible tant que les commandes n'existent pas.
- Ce parcours ne fait aucune action : il montre moins bien les rôles en démo.

**Lien avec le backlog V2.4** : « Système d'analyse de l'activité du site » (super-admins, nice to have), « Panel de modération ».

## Option C : créer et lancer un nouveau réseau, de bout en bout

**Pour qui** : l'admin national ou l'admin régional.

**Idée** : un assistant guidé, en quelques étapes, pour lancer un réseau sans rien oublier.

**Étapes**

1. L'admin clique sur « Lancer un réseau ».
2. Étape 1 : nom, commune (la région est déduite), courte description.
3. Étape 2 : il choisit ou crée le référent (mot de passe temporaire affiché une fois).
4. Étape 3 : il relit une liste de contrôle (commune, description, référent, position sur la carte).
5. Il publie : le réseau devient visible sur la carte et dans la liste.
6. Le référent se connecte et complète la fiche du réseau.

**Écrans** (2) : assistant en 3 étapes ; liste des réseaux « en préparation » (pas encore visibles).

**Données** : aucune nouvelle table. Les champs `visible` et `active` de `Network` (T11) suffisent.

**Effort** : environ 4 à 5 jours d'agents. Il réutilise les API de T17 (comptes) et T22 (réseaux).

**Risques**

- Recouvre en grande partie les écrans de gestion des réseaux et des comptes déjà prévus (T20 à T23). Le gain réel est l'enchaînement guidé, pas une nouvelle fonction.
- Moins « national » que A : un admin régional fait le même parcours.

**Lien avec le backlog V2.4** : « Création / gestion / suppression d'un réseau » (admins), « Page description d'un réseau » (tous).

## Comparaison

| | A : ouvrir une région | B : tableau de bord | C : lancer un réseau |
|---|---|---|---|
| Rôle mis en avant | admin national | admin national et régional | admin national et régional |
| Actions (écriture) | oui | non | oui |
| Nouvelle donnée | 1 champ sur `Region` | aucune | aucune |
| Effort estimé | ~6 jours | ~4 jours | ~4 à 5 jours |
| Nouveau par rapport au socle | fort | moyen | faible |
| Utile avant les commandes | oui | partiellement | oui |

Les efforts sont des estimations, pas des mesures.

## Recommandation

**Option A.** Raisons :

1. C'est le seul parcours qui demande vraiment le rôle d'admin national. La lettre de mission met la gestion nationale en priorité.
2. Il répond à un besoin du backlog (déploiement par région) et prépare la sortie d'Occitanie.
3. Il marche sans les commandes, donc avant la parité.
4. Il est déjà dans le plan (T45 à T50) : pas de changement de calendrier.

Si le temps le permet, une partie de B (chiffres par région) est déjà incluse dans la page « Régions » de A.

## Questions pour Sabine

1. Quelle option choisissez-vous (A, B ou C, ou un mélange) ?
2. Option A : peut-on fermer une région qui a encore des réseaux actifs ?
3. Qui sera l'admin national réel (personne ou structure) ?
4. Quelle région serait la prochaine à ouvrir, pour la démo ?
