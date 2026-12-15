# Inventaire des fonctions de Solalim en production

Date : 10/12/2026. Rédaction : Claude, pour Wassim et Marius.
But : lister toutes les fonctions de la version en production. En isopérimètre, cette liste sert de cahier des charges.

## 1. Sources

| Source | Détail |
|---|---|
| Code de production | Dépôt public `https://github.com/fab13n/caracole`. Branche `civam-prod` (dernier commit le 01/03/2026). `master` a 2 commits de plus, sur le déploiement seulement. Lien trouvé dans `Documents/AnneeDerniere/Technique/Documents initiaux/Note technique.pdf`. Le pied de page du site ne donne pas ce lien. |
| Site public | `https://solalim.civam-occitanie.fr`, pages visibles sans compte (accueil, carte, page réseau, inscription), lues le 10/12/2026. |
| Mode d'emploi référents | `Documents initiaux/2109-mode-d'emploi-REFERENTS-outil de commande-solalim.pdf` (septembre 2021). |
| Travaux du binôme précédent | Cahier des charges V1, fichier `V2.4 - Liste des fonctionnalités et priorisation.xlsx`, notes de distribution (Terre de Caylus, 18/12/2025). |
| Nouveau dépôt | `mxrjup/solalim`, branche `development`, commit `1e13a78`. |

Limites :
- Je n'ai pas de compte sur la production. Les écrans réservés aux membres ont été lus dans le code, pas sur le site.
- Rien ne prouve que le commit déployé est le dernier de `civam-prod`. Demandez au mainteneur le commit en production.

Notation des sources : `urls.py` = `floreal/urls.py`. `views/x.py` = `floreal/views/x.py`. Les routes sont relatives à la racine du site.

## 2. Vocabulaire du code

| Terme du code | Sens |
|---|---|
| `Network` (réseau, « circuit ») | Groupement d'achat. Champs : nom, description longue (texte riche), description courte, image, commune (`Ville`), position GPS, visible, actif, validation automatique des candidatures. |
| `NetworkSubgroup` (sous-groupe) | Partie d'un réseau, souvent un lieu de retrait. Optionnel. |
| `NetworkMembership` (adhésion) | Lien utilisateur–réseau. Rôles cumulables : acheteur, candidat, producteur, admin réseau, admin sous-groupe. Historisé : dates `valid_from` et `valid_until`. Une modification ferme l'ancienne ligne et crée une nouvelle. |
| `Delivery` (commande) | Vente d'un producteur dans un réseau. 5 états : A En préparation, B Ouverte, C Admins, D Gelée, E Terminée. Dates : date de gel (« commander avant ») et date de distribution. |
| `Product` (produit) | Produit d'une commande. Champs : nom, prix, unité, quantité par carton, quota, quantum (fraction commandable), poids unitaire, description, image, ordre d'affichage. Un produit appartient à une seule commande. |
| `Purchase` (achat) | Quantité d'un produit commandée par un utilisateur. Un seul achat par produit et par utilisateur. |
| `AdminMessage` | Message affiché à tous ou aux membres d'un réseau. |
| `JournalEntry` | Journal des actions. |
| `Bestof` | Classement des acheteurs par montant cumulé. |

Rôles réels dans le code :

| Rôle cahier des charges | Rôle dans le code |
|---|---|
| Visiteur | utilisateur non connecté |
| Consommateur | `is_buyer` (« mangeur ») et `is_candidate` (en attente) |
| Producteur | `is_producer` dans un réseau |
| Gestionnaire de réseau | `is_staff` d'adhésion (« référent », « admin réseau ») et `is_subgroup_staff` (« régulateur », admin de sous-groupe) |
| Admin | `User.is_staff` (admin global) et `is_superuser` (admin Django) |

## 3. Inventaire par rôle

Colonne « Nouveau dépôt » : **Oui** = fait, **Partiel** = commencé, **Non** = absent. Colonne mise à jour le 15 déc après l'audit (`docs/audit-2026-12.md`, F4 et F5) : V2, V4, V5 et V7.

### 3.1 Visiteur (non connecté)

| N° | Fonction | Détail | Source | Nouveau dépôt |
|---|---|---|---|---|
| V1 | Page d'accueil | Texte d'accueil éditable (Wagtail) et liste des réseaux visibles et actifs, avec commune, département, description courte et bouton « Rejoindre ». | `/` · `views/index_views.py` · `index_unlogged.html` · `pages/models.py` (`TexteDAccueil`) | Partiel : liste paginée des réseaux (`/network`). Pas de texte éditable. |
| V2 | Carte des réseaux | Carte des réseaux visibles avec position, et des producteurs géolocalisés de ces réseaux. | `/map.html` · `views/map_views.py` | Non : la page vide `/map-network` a été supprimée par l'audit (F4). |
| V3 | Page de présentation d'un réseau | Description riche, image, statut de l'utilisateur (non-membre, candidat, membre). | `/nw-<id>/presentation.html` · `views/network_views.py:reseau` | Partiel : `/network/:id` (nom, description, lieu, image). |
| V4 | Créer un compte | Prénom, nom, téléphone, e-mail, mot de passe x2. Nom et prénom remis en forme. E-mail unique. Compte désactivé : inscription refusée. Connexion automatique après inscription. | `/accounts/register` · `views/user_registration.py` | Non : le faux formulaire a été supprimé par l'audit (F5). |
| V5 | Se connecter / se déconnecter | Identifiant = e-mail. Authentification Django. | `/accounts/` · `django-registration-redux` | Non : le faux formulaire a été supprimé par l'audit (F5). |
| V6 | Mot de passe oublié | Lien de réinitialisation par e-mail. | `/accounts/password/reset` | Non |
| V7 | Pages de contenu | Pages éditables : « Lancez votre réseau ! », mentions légales. Recherche plein texte dans ces pages. | `/pages/…` · `pages/models.py` (`CustomPage`) · `search/views.py` | Partiel : page `/privacy` en dur ; `/about` et `/contact` supprimées par l'audit (F4). |

### 3.2 Consommateur (acheteur, « mangeur »)

| N° | Fonction | Détail | Source | Nouveau dépôt |
|---|---|---|---|---|
| C1 | Accueil connecté | Liste de mes réseaux, signal « commande ouverte », nombre de commandes ouvertes, réseaux non rejoints. | `/` · `index_logged.html` | Non |
| C2 | Candidater à un réseau | Crée une candidature. Si le réseau a la validation automatique et que l'utilisateur a déjà été accepté dans un autre réseau, l'adhésion est immédiate et un e-mail part. | `/candidacy/nw-<id>` · `views/candidacies.py:create_candidacy` | Non |
| C3 | Annuler sa candidature | Ferme la candidature en attente. | `/candidacy/nw-<id>/u-<id>/cancel` · `cancel_candidacy` | Non |
| C4 | Quitter un réseau | Retire l'utilisateur des membres du réseau. | `/nw-<id>/leave` · `leave_network` | Non |
| C5 | Voir les commandes ouvertes | Par réseau : commandes en état B, C ou D, dates de gel et de distribution, compte à rebours « J-xx », mes achats et total par commande, messages du réseau et messages généraux. | `/orders.html` · `views/order_views.py:orders` | Non |
| C6 | Passer et modifier une commande | Saisie des quantités par produit. Respect du quantum. Produit épuisé signalé. Mise à zéro = annulation de l'achat. Possible seulement en état « Ouverte ». | `/dv-<id>/buy.html` · `views/buy.py` | Non |
| C7 | Gestion des quotas | Si un produit dépasse son quota, le dernier achat est réduit ou supprimé (premier arrivé, premier servi). | `floreal/penury.py:set_limit` | Non |
| C8 | Voir le détail de ses achats | Récapitulatif JSON d'une commande pour l'utilisateur. | `/dv-<id>/buy.json` · `views/view_purchases.py` | Non |
| C9 | Historique d'achats | Tous mes achats, groupés par réseau puis par commande, avec totaux. | `/history` · `views/directory_views.py:view_history` | Non |
| C10 | Mon compte | Page compte, rang dans le classement des acheteurs (bestof). | `/user.html` · `views/users.py:user` | Non |
| C11 | Modifier mes informations | Prénom, nom, téléphone. L'e-mail n'est pas modifiable par l'utilisateur. | `/accounts/update` · `user_update` | Non |
| C12 | Changer de mot de passe | Avec l'ancien mot de passe. | `auth_password_change` (django-registration) | Non |
| C13 | Me désinscrire | Ferme toutes les adhésions, désactive le compte, déconnecte. Refusé pour un admin. | `/accounts/deactivate` · `user_deactivate` | Non |
| C14 | Annuaire du réseau (vue membre) | Liste des admins, producteurs et régulateurs de mon sous-groupe. Pas la liste des autres acheteurs. | `/nw-<id>/directory`, `/sg-<id>/directory` · `view_directory` | Non |
| C15 | Recevoir les e-mails | Réponse à la candidature. Récapitulatif de commande envoyé par un admin (voir G16). | `candidacies.py`, `invoice_mail.py` | Non |

### 3.3 Producteur

Le producteur a les mêmes droits que l'admin réseau sur ses commandes, avec des limites.

| N° | Fonction | Détail | Source | Nouveau dépôt |
|---|---|---|---|---|
| P1 | Accès à l'administration | Voit les réseaux où il est producteur et ses propres commandes. | `/admin/reseaux.html` · `views/network_views.py:admin` | Non |
| P2 | Créer une commande | Vide (nommée « Mois Année ») ou par copie d'une de ses anciennes commandes. Le producteur est lié d'office. | `/new-dv/nw-<id>`, `/new-dv/nw-<id>/list-producer` · `views/delivery_views.py` | Non |
| P3 | Saisir les produits | Voir G6. Le producteur ne peut pas changer le producteur lié. | `/admin/dv-<id>/edit` · `views/edit_delivery_products.py` | Non |
| P4 | Changer l'état de la commande | Préparation → Ouverte → Gelée → Terminée. | `/dv-<id>/set-state/<état>` | Non |
| P5 | Voir et exporter les achats | Tableau en ligne, Excel, PDF tableau, PDF cartes. | Voir G11 | Non |
| P6 | Ma présentation | Texte riche, image, position (GPS ou Plus Code). Sert de description par défaut des commandes et place le producteur sur la carte. | `/u-<id>/edit-description` · `user_description_and_image` | Non |
| P7 | Messages au réseau | Poster, modifier, supprimer un message pour son réseau. | `/set-message`, `/edit-message/<id>` · `views/message_views.py` | Non |
| P8 | Archives | Voir les commandes terminées, supprimer les commandes vides. | `/nw-<id>/archives` | Non |

### 3.4 Gestionnaire de réseau (admin réseau / référent, et régulateur de sous-groupe)

| N° | Fonction | Détail | Source | Nouveau dépôt |
|---|---|---|---|---|
| G1 | Tableau de bord d'administration | Par réseau : commandes actives avec état, dates, producteur, indicateur « sans achat » ; candidatures en attente ; messages ; menu d'actions. Menu de saut si plusieurs réseaux. | `/admin/reseaux.html` · `network_views.py:admin` · `admin_reseaux.html` | Non |
| G2 | Gérer les candidatures | Accepter ou refuser. E-mail automatique à l'utilisateur. Page dédiée qui regroupe tous mes réseaux. | `/candidacy/…/set-response/<Y/N>`, `/admin/candidacies` · `candidacies.py` | Non |
| G3 | Réglages du réseau | Visible ou non sur l'accueil. Validation automatique des candidatures oui/non. | `/nw-<id>/set-visibility/<v>`, `/nw-<id>/set-validation/<v>` | Non |
| G4 | Présentation du réseau | Description riche, description courte, image, position. | `/nw-<id>/edit-description` | Partiel : édition nom, description, lieu, image (`/network/:id/edit`). |
| G5 | Créer une commande | Vide, ou copie d'une commande du réseau, ou copie d'une commande d'un autre réseau que je gère. La copie reprend produits et description, sans les quotas. | `/new-dv/…` · `delivery_views.py:list_delivery_models`, `create_delivery` | Non |
| G6 | Éditer une commande et ses produits | Nom, état, producteur lié, description, date de gel, date de distribution. Produits : ordre (flèches), nom, prix, unité (normalisée : « kilo » → « kg »…), quantité par carton, quota, quantum, poids, image (réduite), description. Ajout, suppression, import de produits d'anciennes commandes. Prévisualisation de la page d'achat. Seulement en état A, B ou C. | `/admin/dv-<id>/edit`, `/admin/dv-<id>/products.json`, `/dv-<id>/preview.html` · `edit_delivery_products.py`, `models.py:Product._normalize_unit` | Non |
| G7 | Renommer une commande | En 2 clics. | `/dv-<id>/set-name/<nom>` | Non |
| G8 | Cycle de vie d'une commande | États A → E. Le passage à « Gelée » remplit la date de gel si vide. L'état C « Admins » bloque les acheteurs mais laisse les admins modifier (usage Floréal seulement, selon le mode d'emploi). | `/dv-<id>/set-state/<état>` · `models.py:Delivery` | Non |
| G9 | Modifier les achats des membres | Grille produits × membres. Ajout, modification, suppression d'achats. Contrôle des quotas. Le régulateur ne voit que son sous-groupe. Seulement en état A, B ou C (pas en « Gelée »). | `/admin/dv-<id>/purchases`, `/admin/dv-<id>/all_purchases` · `edit_delivery_purchases.py` | Non |
| G10 | Archives | Commandes terminées. Suppression d'une commande vide ou de toutes les commandes vides. Une commande non vide ne se supprime que par l'admin Django. | `/nw-<id>/archives`, `/dv-<id>/delete`, `/nw-<id>/delete-empty-archives` | Non |
| G11 | Récapitulatifs d'une commande | Par produit et par acheteur : quantités, cartons, poids, prix, totaux. Formats : en ligne (HTML + JSON), Excel (`.xlsx`, avec formules), PDF tableau, PDF cartes à imprimer (une carte par acheteur). Découpage par sous-groupe si le réseau en a. Options : afficher produits ou acheteurs vides. | `/dv-<id>.html`, `.xlsx`, `.pdf`, `-cards.pdf`, `/dv-<id>/purchases.json`, `/dv-<id>/sg-<id>/purchases.json` · `view_purchases.py`, `spreadsheet.py`, `latex.py`, `delivery_description.py` | Non |
| G12 | Tableau croisé de plusieurs commandes | Qui a commandé dans quelles commandes, pour un ensemble d'états. HTML et PDF. | `/nw-<id>/all-deliveries/<états>.html` et `.pdf` · `view_purchases.py:all_deliveries` | Non |
| G13 | Gérer les membres | Page JS : pour chaque utilisateur et chaque réseau géré, cocher acheteur, admin réseau, admin sous-groupe, producteur ; choisir le sous-groupe. Chaque changement est historisé. | `/admin/users.html`, `/admin/users.json` · `views/users.py` | Non |
| G14 | Annuaire complet | Admins, producteurs, régulateurs, acheteurs, candidats, avec date du dernier achat. Vue par sous-groupe. | `/nw-<id>/directory`, `/sg-<id>/directory` | Non |
| G15 | Messages | Poster, modifier, supprimer un message (titre + texte court, 280 caractères) pour un réseau. | `/set-message`, `/edit-message/<id>`, `/unset-message/<id>` | Non |
| G16 | E-mail récapitulatif aux acheteurs | Pour les commandes gelées : choix des destinataires, objet et corps modifiables (gabarit Django), envoi en masse d'un récapitulatif personnalisé (achats et total par commande). Affiche le texte envoyé. | `/nw-<id>/invoice-mail-form` · `views/invoice_mail.py` · `invoice_mail.txt` | Non |
| G17 | Présentation des producteurs | L'admin réseau peut éditer la fiche d'un producteur de son réseau. | `/u-<id>/edit-description` | Non |
| G18 | Liste des e-mails des membres | Vue HTML et PDF. Fonctions présentes dans le code mais **sans route** dans `urls.py`. Probablement inactives. | `network_views.py:view_emails`, `view_emails_pdf` | Non |

### 3.5 Admin global (staff) et super-admin

| N° | Fonction | Détail | Source | Nouveau dépôt |
|---|---|---|---|---|
| A1 | Administrer tous les réseaux | Le staff voit et gère tous les réseaux actifs avec tous les droits d'un admin réseau. | `network_views.py:admin`, `getters.py:must_be_prod_or_staff` | Non |
| A2 | Créer un réseau | Par URL. Le créateur devient admin du réseau. | `/new-nw/<nom>` · `create_network` | Partiel : `POST /network` et `/network/create`, sans contrôle des droits. |
| A3 | Supprimer ou désactiver un réseau | Pas d'écran dédié. Champ `active` et suppression via l'admin Django. | `models.py:Network.active` · `/admin/db/` | Partiel : `DELETE /network/:id`, sans contrôle des droits. |
| A4 | Gérer tous les utilisateurs | Comme G13, sur tous les réseaux. En plus : modifier nom, prénom, e-mail, téléphone, statut admin global. | `/admin/users.json` · `users.py:_user_update` | Non |
| A5 | Messages à tout le monde | Message affiché à tous les utilisateurs. | `/new-message/everyone` · `message_views.py` | Non |
| A6 | Usurper une identité | Se connecter « en tant que » un autre utilisateur, pour le support. | `/admin/impersonate/` · paquet `django-impersonate` | Non |
| A7 | Journal des actions | Les 1024 dernières actions, groupées par jour, avec liens vers réseaux, utilisateurs, commandes. | `/admin/journal` · `views/journal_views.py`, `models.py:JournalEntry` | Non |
| A8 | Classement des acheteurs | Bestof : total cumulé et rang de chaque acheteur. | `/bestof` · `network_views.py:bestof`, `models.py:Bestof` | Non |
| A9 | Gestion du contenu rédactionnel | Admin Wagtail : texte d'accueil, pages libres, documents. | `/admin/pages/`, `/documents/` · `pages/`, `customize_wagtail/` | Non |
| A10 | Admin base de données | Admin Django : accès direct à toutes les tables (sous-groupes, réseaux, achats…). C'est le seul moyen de créer un sous-groupe. | `/admin/db/` · `floreal/admin.py` | Non |

### 3.6 Traitements automatiques et transverses

| N° | Fonction | Détail | Source | Nouveau dépôt |
|---|---|---|---|---|
| T1 | Gel automatique | Chaque nuit à 00h10 : les commandes ouvertes dont la date de gel était la veille passent en « Gelée ». Précision : la date seulement, pas l'heure. | `management/commands/floreal_scheduler.py` · `models.py:Delivery.freeze_overdue_deliveries` | Non |
| T2 | Calcul du classement | Chaque nuit à 00h00 : recalcul du bestof. | `floreal_scheduler.py` · `Bestof.update` | Non |
| T3 | Journalisation | Chaque action importante (création, état, achats, adhésions, téléchargements) écrit une ligne de journal. | `JournalEntry.log` dans toutes les vues | Non |
| T4 | Normalisation des unités | « kilo » → « kg », « 0,5 kg » → « 500g » + poids, « 0,75 l » → « 75cl »… | `models.py:Product._normalize_unit` | Non |
| T5 | Recherche de réseau | Chaîne de recherche calculée (nom, description courte, commune, département, sans accents). Le champ existe ; je n'ai pas trouvé d'écran qui l'utilise. | `models.py:Network.save` | Non |
| T6 | Référentiel des communes | Table des communes françaises avec coordonnées, rattachée aux réseaux. Décodage des Plus Codes Google. | `villes/` | Non |
| T7 | Traitement des images produit | Le serveur recadre l'image en carré, la réduit et la convertit en JPEG. La note technique cite aussi une réduction côté navigateur. | `edit_delivery_products.py:_convert_image`, Note technique | Non |
| T8 | E-mails | Envoi SMTP, préfixe « [Circuits Courts Civam] ». | `solalim/settings.py` | Non |

## 4. Ce que la production ne fait pas

Ces besoins figurent dans le cahier des charges V1 du binôme précédent. **Ils n'existent pas en production.** En isopérimètre strict, ils sont hors périmètre :

- paiement en ligne, portefeuille, suivi financier (le paiement se fait auprès du producteur ou par virement, selon la page du réseau Caracole-Cabas) ;
- clôture à une heure précise (aujourd'hui : date seulement, voir T1) ;
- envoi automatique des commandes au producteur ;
- rappels avant clôture, SMS ;
- renouvellement automatique (AMAP) ;
- banque alimentaire ;
- récapitulatifs mensuels par producteur ou par acheteur ;
- statut d'adhésion et export CSV des adhérents ;
- correction des achats pendant la distribution (la commande est alors « Gelée », donc G9 est bloqué) ;
- multi-régions.

Action : faites valider par Sabine Delcourt la frontière entre isopérimètre et nouveautés. Le cahier des charges V1 mélange les deux.

## 5. Écarts et anomalies relevés dans le code de production

À vérifier avec le mainteneur. Ne pas les reproduire.

1. **Gel automatique peut-être inactif.** Les deux tâches de nuit ont le même identifiant `auto_freeze_deliveries` avec `replace_existing=True` (`floreal_scheduler.py`). La tâche bestof remplace probablement la tâche de gel. Hypothèse non testée.
2. **« Nettoyeur » de minuit.** Le mode d'emploi de 2021 décrit une suppression automatique des commandes terminées et vides. Le code actuel n'a pas cette tâche. La suppression est manuelle (G10).
3. **Droits des producteurs.** `edit_delivery_products` et `set_delivery_state` vérifient seulement « producteur du réseau ». Un producteur peut donc modifier la commande d'un autre producteur du même réseau, s'il connaît l'URL.
4. **`/admin/users.json` sans protection CSRF** (`@csrf_exempt`) alors qu'il modifie des droits.
5. **Changement d'état par simple lien GET** (`set-state`, `set-visibility`, `delete`…). Sensible au CSRF.
6. **Annulation de candidature** : `request.GET.get(next, …)` utilise la fonction `next` au lieu de la chaîne `"next"`. La redirection va toujours à l'accueil.
7. **Code mort** : `json_memberships` est appelé dans `edit_user_memberships.html` mais n'existe pas dans `urls.py`. Ce gabarit semble inutilisé. G18 n'a pas de route.
8. **Quota** : la réallocation équitable (`allocate`) existe, mais n'est jamais appelée (`reallocate=False`). Règle réelle : premier arrivé, premier servi.
9. **Mentions légales** : lien présent dans le pied de page. Le binôme précédent l'a signalé comme défaillant.

## 6. Couverture par le nouveau dépôt (branche `development`)

Fait ou commencé :
- CRUD des réseaux : `GET /network/:id`, `GET /network/page/:page`, `POST /network`, `PUT /network/:id`, `DELETE /network/:id` (`back/src/network/`). Pages front liste, détail, création, édition (`front/src/modules/network/`).
- Stockage d'images MinIO (`back/src/minio/`).
- Formulaires connexion et inscription sans back (`front/src/modules/form/auth/`).
- Coquilles de pages : carte, à propos, contact, confidentialité.

Bilan : sur les 66 fonctions de cet inventaire, 9 sont partielles (V1 à V5, V7, G4, A2, A3), aucune n'est complète, 57 sont absentes. Aucune route n'est protégée. Le modèle Prisma n'a qu'une table `Network` (`back/prisma/schema.prisma`). Il manque : utilisateurs, adhésions et rôles, sous-groupes, commandes, produits, achats, messages, journal.

## 7. Suite proposée

1. Demandez au mainteneur : le commit déployé, un dump anonymisé de la base, la liste des réseaux qui utilisent les sous-groupes et l'état « Admins ».
2. Vérifiez les écrans connectés sur la production avec un compte de test (le binôme précédent en avait créé).
3. Faites valider la section 4 par Sabine Delcourt.
4. Transformez les sections 3.1 à 3.6 en tickets (un ticket par numéro).
