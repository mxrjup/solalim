# Critères retenus avec le demandeur, et jeu d'essai à relire

Tâche #388. Date : 22 décembre 2026. Auteur : agent M. À valider par Sabine Delcourt (CIVAM Occitanie) avant le **22 janvier 2027**.

Pourquoi ce document : la lettre de mission dit que « les pages clés respectent les critères de conformité du RGAA **retenus avec le demandeur** » (même règle pour le RGESN), et que le demandeur **relit le jeu d'essai**. Sans cette liste, nous ne pouvons pas prouver ces deux promesses.

Ce que ce document n'est pas : un audit complet. Il propose une liste courte et dit où nous en sommes. L'audit détaillé est dans `docs/qualite/audit-rgaa.md` et `docs/qualite/eco-conception.md`.

## 1. Les pages clés

On propose ces pages, celles qu'un visiteur ou un gestionnaire utilise dans le MVP :

| Page | Adresse | Qui |
|---|---|---|
| Accueil | `/` | visiteur |
| Liste des réseaux | `/network` | visiteur |
| Fiche d'un réseau | `/network/<numéro>` | visiteur |
| Carte des réseaux | `/carte` | visiteur |
| Connexion | `/connexion` | visiteur |
| Aide | `/aide` | visiteur |
| Liste des comptes | `/comptes` | admin |
| Formulaire d'un réseau (créer, modifier) | `/network/create`, `/network/<numéro>/edit` | admin, référent |
| Création d'un compte | `/comptes/nouveau` | admin |

## 2. RGAA 4.1 : les critères proposés

État : **conforme** = contrôlé par un test automatique ou une lecture du code, sans défaut connu ; **à corriger** = défaut connu ; **à contrôler par un humain** = un agent ne peut pas conclure (audit à la main, #145).

| Critère RGAA 4.1 | Ce que le critère demande | Pages | État |
|---|---|---|---|
| 1.1 | Chaque image porteuse d'information a une alternative textuelle | toutes | conforme pour l'absence d'alternative (axe) ; **à contrôler par un humain** : l'alternative dit-elle la bonne chose ? |
| 3.2 | Contraste suffisant du texte | toutes | conforme pour les textes simples (axe) ; **à contrôler par un humain** : textes sur image, survol, focus |
| 3.3 | Contraste suffisant des composants d'interface (bordure des champs) | formulaires | **à contrôler par un humain** : la bordure des champs n'est pas mesurée |
| 6.1 | Chaque lien est explicite | toutes | conforme (axe, revue de code) |
| 7.3 | Les scripts sont utilisables au clavier | toutes, dont la carte | **à contrôler par un humain** (menu mobile, recherche de commune, carte) |
| 7.5 | Les messages de statut sont annoncés (rôles `status` et `alert`) | formulaires, listes | conforme dans les tests unitaires ; **à contrôler par un humain** avec un lecteur d'écran |
| 8.3 | La langue de la page est donnée | toutes | conforme (`lang="fr"`) |
| 8.6 | Chaque page a un titre de page pertinent | toutes | conforme (#314) |
| 9.1 | Les titres sont bien structurés | toutes | conforme pour l'ordre (axe) ; le titre de `BaseForm` est maintenant un `h2` (à confirmer dans #146) |
| 10.4 | Le texte reste lisible à 200 % de zoom | toutes | **à contrôler par un humain** |
| 10.7 | Le focus est visible | toutes | **à contrôler par un humain** |
| 10.11 | Pas de perte de contenu à 320 px de large | toutes | **à contrôler par un humain** |
| 11.1 | Chaque champ a une étiquette | formulaires | conforme (axe, `ElementForm`) |
| 11.10 | Le contrôle de saisie est utilisé de manière pertinente (champs obligatoires, format attendu, erreur liée au champ) | formulaires | en partie corrigé dans le code (`ElementForm` : `aria-invalid`, `aria-describedby` ; erreurs reliées au champ par `fieldErrors.ts`). L'audit du 18 décembre le donnait encore ouvert : à confirmer dans #146 et #145 |
| 11.11 | Une aide aide à corriger l'erreur | formulaires | conforme pour le formulaire de réseau (revue `accessibility-tester`, 22 décembre) ; **à contrôler par un humain** pour les autres formulaires |
| 12.6 | Les zones de regroupement de contenus présentes dans plusieurs pages (en-tête, navigation, contenu, pied de page) peuvent être atteintes ou évitées | toutes | repères nommés conformes (`nav` « Menu principal » et « Pied de page ») ; l'évitement dépend du lien d'évitement (12.7) |
| 12.7 | Un lien d'évitement mène au contenu | toutes | **à corriger** : aucun lien « Aller au contenu » dans `App.vue` (issue ouverte pour l'agent W) |
| 12.8 | L'ordre de tabulation est logique | toutes | **à contrôler par un humain** |
| 12.9 | Pas de piège au clavier | carte | **à contrôler par un humain** (carte Leaflet) |

Pour l'état « conforme » : les 10 pages de la liste de `audit-rgaa.md` n'ont aucune violation axe au 18 décembre. La carte et la création de compte n'y étaient pas encore ; elles sont à ajouter à ce contrôle.

## 3. RGESN 2024 : les critères proposés

Les numéros sont ceux de la grille de `docs/qualite/eco-conception.md` (RGESN 2024). Score actuel : 59 % (37 critères conformes sur 63), contre 32 % pour l'application actuelle au début du PFE 2025.

| Critère | Ce que le critère demande | État |
|---|---|---|
| 1.5 | Utilisable sur un terminal de 5 ans ou plus | **à contrôler par un humain** (test sur un vrai terminal, #151) |
| 1.11 | Revue régulière des impacts | conforme : le test `page-weight` tourne à chaque PR |
| 1.12 | Déclaration ou politique d'écoconception publiée | conforme : page `/eco-conception`, liée du pied de page |
| 3.4 | Protocole adapté aux contenus | conforme (gzip dans nginx) |
| 4.1 | Utilisable en bas débit | conforme (99 à 200 Ko par page, hors tuiles) |
| 4.5 | L'utilisateur décide d'activer un service tiers | conforme (bouton « Afficher la carte ») |
| 5.1, 5.2 | Format et compression des images | **à corriger** : les images envoyées pour un réseau sont gardées telles quelles (prévu dans l'ADR 0008) |
| 6.1, 6.2 | Poids et nombre de requêtes maximum par écran | conforme (250 Ko, 30 requêtes, contrôlé en CI) |
| 7.3, 7.4 | Durée de conservation des données, suppression après expiration | conforme en code (le journal garde 12 mois et se purge chaque jour ; sessions 8 h et 7 jours) ; **la grille de `eco-conception.md` n'est pas encore mise à jour** (elle dit « jamais purgé ») : à corriger |
| 8.x | Hébergement | **à décider** avec le choix de l'hébergement (#134) |

## 4. Le jeu d'essai, pour relecture par Sabine

Source : `back/src/seed/seed-data.ts`. Les noms sont inventés (aucune personne réelle) ; les communes sont réelles. Les référents ont une adresse `prénom.nom`, les admins une adresse `admin.<région>`, toutes à un domaine de test. Le mot de passe d'essai est celui de `SEED_PASSWORD`.

**À relire** : les noms de réseaux et leurs descriptions courtes sont-ils réalistes ? Les communes et les régions sont-elles bien choisies ? Faut-il d'autres cas (réseau sans référent, réseau d'une région fermée) ?

**Comptes**

| Rôle | Nombre | Détail |
|---|---|---|
| Admin national | 1 | Camille Durand |
| Admin régional | 3 | Nadia Benali (Occitanie), Julien Moreau (Nouvelle-Aquitaine), Élodie Garnier (Auvergne-Rhône-Alpes) |
| Référent de réseau | 20 | un par réseau qui en a un (voir le tableau) |

**Régions ouvertes** : Occitanie, Nouvelle-Aquitaine, Auvergne-Rhône-Alpes.

**25 réseaux** (20 avec un référent, 5 sans)

| Réseau | Commune | Région | Référent |
|---|---|---|---|
| Paniers du Lez | Montpellier | Occitanie | Marie Lefèvre |
| Jardins de la Garonne | Toulouse | Occitanie | Thomas Roux |
| Coteaux du Tarn | Albi | Occitanie | Sophie Fabre |
| Fruits du Quercy | Cahors | Occitanie | Lucas Blanc |
| Panier des Causses | Millau | Occitanie | Hélène Vidal |
| Terres du Roussillon | Perpignan | Occitanie | Antoine Serre |
| Circuit court nîmois | Nîmes | Occitanie | Inès Cazal |
| Paniers de la Cité | Carcassonne | Occitanie | aucun |
| Terres du Gers | Auch | Occitanie | aucun |
| Jardins de l'Étang | Sète | Occitanie | aucun |
| Panier girondin | Bordeaux | Nouvelle-Aquitaine | Clara Dupuy |
| Jardins du Limousin | Limoges | Nouvelle-Aquitaine | Paul Chastaing |
| Poitou en direct | Poitiers | Nouvelle-Aquitaine | Léa Mercier |
| Périgord gourmand | Périgueux | Nouvelle-Aquitaine | Nicolas Lasserre |
| Vallée de l'Agenais | Agen | Nouvelle-Aquitaine | Manon Bordes |
| Béarn paysan | Pau | Nouvelle-Aquitaine | Pierre Larrieu |
| Charente fermière | Angoulême | Nouvelle-Aquitaine | aucun |
| Deux-Sèvres solidaires | Niort | Nouvelle-Aquitaine | aucun |
| Lyon en circuit court | Lyon | Auvergne-Rhône-Alpes | Julie Perrin |
| Paniers du Grésivaudan | Grenoble | Auvergne-Rhône-Alpes | Maxime Gaillard |
| Limagne d'ici | Clermont-Ferrand | Auvergne-Rhône-Alpes | Camille Chabrier |
| Lac et montagne | Annecy | Auvergne-Rhône-Alpes | Romain Collomb |
| Loire fermière | Saint-Étienne | Auvergne-Rhône-Alpes | Anaïs Ferrand |
| Savoie paysanne | Chambéry | Auvergne-Rhône-Alpes | Karim Mansouri |
| Velay vert | Le Puy-en-Velay | Auvergne-Rhône-Alpes | Laure Chapuis |

## 5. La suite

- Marius envoie à Sabine la liste des sections 2 et 3 et le tableau de la section 4 (brouillon dans l'issue `humain` de cette tâche). Réponse demandée avant le **22 janvier 2027**.
- Après l'accord de Sabine, la liste devient la référence du rapport : elle prouve le critère de succès de la lettre.
- #145 (audit à la main) et #146 (corrections RGAA) suivent cette liste : un critère de la section 2 est « conforme » seulement quand #145 l'a contrôlé.
