# Éco-conception : NumÉcoDiag et déclaration RGESN

Tâche T53 (#147), parties 1, 2b et 2c. Mesure du 19 décembre 2026, sur la branche `development` plus cette PR. Mise à jour du 23 décembre : critères 7.3 et 7.4 seulement. À refaire sur la version du MVP (12 février 2027).

## Résumé

|                                                          | Application actuelle (début du PFE 2025)        | Nouvelle application (déc. 2026)                    |
| -------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------- |
| Score NumÉcoDiag                                         | 32 % (19 conformes sur 59 critères applicables) | **60 %** (38 conformes sur 63 critères applicables) |
| Si l'hébergement final vaut celui d'OVHcloud (section 8) | —                                               | 76 % (48 sur 63)                                    |

- Formule : celle du fichier `docs/heritage/numecodiag-debut-pfe-2025.xlsx` : conformes / (79 − non applicables). « À évaluer » compte comme non conforme.
- Écart à noter : `docs/heritage/README.md` cite 37 % pour l'application actuelle. Le fichier calcule 32 %. Le chiffre du fichier fait foi ici.
- La section 8 (hébergement) est « à évaluer » : l'hébergement de recette n'est pas choisi (#134). L'application actuelle était conforme sur 10 critères de cette section grâce à OVHcloud.

## Mesures des pages

Méthode : `npm run build`, `vite preview`, puis Playwright (Chromium, 1280 × 900) ouvre chaque page avec une API simulée (`page.route`) et liste les fichiers chargés. « Compressé » = taille gzip niveau 6 des fichiers texte (JS, CSS, HTML), taille réelle des images. Les tuiles de la carte sont comptées mais pas pesées (serveur d'OpenStreetMap).

| Page                      | Requêtes (fichiers + API + tuiles) | Poids brut | Poids compressé |
| ------------------------- | ---------------------------------- | ---------- | --------------- |
| Accueil `/`               | 13 (12 + 1 + 0)                    | 313 Ko     | 200 Ko          |
| Réseaux `/network`        | 18 (16 + 2 + 0)                    | 218 Ko     | 101 Ko          |
| Fiche réseau `/network/1` | 17 (15 + 2 + 0)                    | 216 Ko     | 100 Ko          |
| Carte `/carte`            | 25 (11 + 2 + 12)                   | 372 Ko     | 146 Ko + tuiles |
| Connexion `/connexion`    | 14 (13 + 1 + 0)                    | 212 Ko     | 99 Ko           |
| Aide `/aide`              | 12 (11 + 1 + 0)                    | 219 Ko     | 100 Ko          |
| Comptes `/comptes`        | 17 (15 + 2 + 0)                    | 214 Ko     | 100 Ko          |

Gains de cette PR :

- Image d'accueil : JPEG de 4143 × 2784 px (884 Ko) remplacé par un WebP de 900 × 605 px (105 Ko). Accueil avant : environ 1,1 Mo brut.
- Icônes de l'en-tête : PNG de 512 px (33 Ko en tout) remplacés par des WebP à la taille affichée × 2 (4,5 Ko).
- Logos du pied de page : PNG (62 Ko) remplacés par des WebP de même taille (23 Ko).
- Logos des réseaux dans la liste : `loading="lazy"`.

Depuis #274, nginx compresse les fichiers du front (gzip) : le poids transféré est proche du poids **compressé** (99 à 200 Ko). Les réponses de l'API ne sont pas compressées (BREACH).

## Budget par page

- 250 Ko compressés au plus par page, tuiles de carte non comptées.
- 30 requêtes au plus par page, tuiles de carte non comptées.
- Le plus gros poste commun : le fichier JS principal (`index-*.js`, 178 Ko brut, 68 Ko compressé). Toute nouvelle dépendance lourde est chargée à la demande (`import()`), comme Leaflet.

Contrôle à chaque PR : `front/e2e/page-weight.e2e.ts` (job `e2e` de la CI, aussi avec `npm run e2e:local`) mesure les 7 pages, la carte après le clic, et échoue au-delà du budget. Le poids est calculé par le test (gzip niveau 6 des fichiers texte), donc il ne dépend pas du serveur.

## Profils de matériel

Le service doit marcher sur :

- un ordinateur de 5 ans ou plus (par exemple 4 Go de mémoire), avec Firefox ou Chrome à jour ;
- un téléphone Android de 5 ans ou plus, écran de 320 px de large au moins ;
- une connexion lente (3G, 1,6 Mbit/s environ) : une page de 300 Ko se charge en moins de 2 s.

Test réel sur un vieux terminal : pas encore fait (critère 1.5).

## Grille NumÉcoDiag

C = conforme, NC = non conforme, NA = non applicable. La colonne « 2025 » reprend l'évaluation de l'application actuelle (`docs/heritage/numecodiag-debut-pfe-2025.xlsx`).

### 1. Stratégie

| N°   | Critère                                                                                                                               | 2025 | Déc. 2026 | Preuve ou raison                                                                                                               |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------- | ---- | --------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 1.1  | a-t-il été évalué favorablement en termes d'utilité en tenant compte de ses impacts environnementaux ?                                | NC   | NC        | Pas d'évaluation d'utilité au regard des impacts.                                                                              |
| 1.2  | a-t-il défini ses cibles utilisatrices ?                                                                                              | C    | C         | Cibles écrites dans la lettre de mission : CIVAM, admins nationaux et régionaux, référents de réseau.                          |
| 1.3  | a-t-il défini les besoins métiers et les attentes réelles des utilisateurs cibles ?                                                   | C    | C         | Besoins tirés de l'application actuelle (`docs/heritage/inventaire-existant.md`) et validés par la demandeuse à chaque sprint. |
| 1.4  | a-t-il défini la liste des profils de matériel que les utilisateurs vont pouvoir employer pour y accéder ?                            | NC   | C         | Profils définis plus bas (section « Profils de matériel »).                                                                    |
| 1.5  | est-il utilisable sur des terminaux âgés de 5 ans ou plus ?                                                                           | NC   | À évaluer | Pas encore testé sur un vrai terminal de 5 ans. Les pages pèsent 100 à 200 Ko compressés, sans framework CSS.                  |
| 1.6  | s'adapte-t-il à différents types de terminaux d'affichage ?                                                                           | NC   | C         | Pages testées à 320 px, 375 px et 1280 px (captures des PR T19 à T31).                                                         |
| 1.7  | a-t-il été conçu avec des technologies standard interopérables plutôt que des technologies spécifiques et fermées ?                   | NC   | C         | Technologies standard et ouvertes : HTML, CSS, Vue, NestJS, PostgreSQL, S3 (MinIO). Note de décision sur la pile.              |
| 1.8  | a-t-il au moins un référent identifié en écoconception numérique ?                                                                    | NC   | C         | Référent : Wassim Ben Nacef (domaine RGAA et RGESN du plan).                                                                   |
| 1.9  | a-t-il identifié des indicateurs pour mesurer ses impacts environnementaux ?                                                          | NC   | C         | Indicateurs : poids transféré et nombre de requêtes par page (section « Mesures »).                                            |
| 1.10 | s'est-il fixé des objectifs en matière de réduction ou de limitation de ses propres impacts environnementaux ?                        | NC   | C         | Objectifs chiffrés : budget par page (section « Budget »).                                                                     |
| 1.11 | réalise-t-il régulièrement des revues pour s'assurer du respect de la réduction ou de la limitation de ses impacts environnementaux ? | NC   | C         | Revue automatique à chaque PR : `front/e2e/page-weight.e2e.ts` (job `e2e` de la CI) fait échouer la CI au-delà du budget.      |
| 1.12 | publie-t-il une déclaration ou une politique d'écoconception ?                                                                        | NC   | C         | Page « Écoconception » du site (`/eco-conception`), liée depuis le pied de page (#147, partie 2b).                             |

### 2. Spécifications

| N°  | Critère                                                                                                                                                              | 2025 | Déc. 2026 | Preuve ou raison                                                                                                                                                     |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.1 | a-t-il été conçu avec une revue de conception et une revue de code en ayant pour un des objectifs de réduire les impacts environnementaux de chaque fonctionnalité ? | NC   | C         | Chaque PR passe une revue croisée. Le modèle de PR demande « éco-conception vérifiée » (`.github/pull_request_template.md`).                                         |
| 2.2 | a-t-il prévu une stratégie de décommissionnement pour ses fonctionnalités, ses composants ou ses environnements non utilisés ?                                       | NC   | NC        | Pas de stratégie de décommissionnement écrite.                                                                                                                       |
| 2.3 | impose-t-il à ses fournisseurs de garantir une démarche de réduction de leurs impacts environnementaux ?                                                             | NC   | NC        | Pas d'exigence écrite envers les fournisseurs (hébergeur pas encore choisi, #134).                                                                                   |
| 2.4 | a-t-il pris en compte les impacts environnementaux des composants d'interface prêts à l'emploi utilisés ?                                                            | NC   | C         | Pas de bibliothèque de composants (ni Bootstrap ni kit UI). Leaflet choisi pour la carte et chargé sur `/carte` seulement.                                           |
| 2.5 | a-t-il pris en compte les impacts environnementaux des services tiers utilisés lors de leur sélection ?                                                              | NC   | C         | Services tiers choisis avec leur coût : tuiles OpenStreetMap sur `/carte` seulement ; API Etalab appelée par le back à l'import des communes, pas par le navigateur. |

### 3. Architecture

| N°  | Critère                                                                                                                                               | 2025 | Déc. 2026 | Preuve ou raison                                                                                         |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | --------- | -------------------------------------------------------------------------------------------------------- |
| 3.1 | repose-t-il sur une architecture, des ressources ou des composants conçus pour réduire leurs propres impacts environnementaux ?                       | NC   | C         | Une seule petite machine, Docker Compose, front statique servi par nginx (note de décision sur la pile). |
| 3.2 | fonctionne-t-il sur une architecture pouvant adapter la quantité de ressources utilisées en fonction de la consommation du service ?                  | NC   | NC        | Pas d'adaptation automatique des ressources (choix voulu : une machine).                                 |
| 3.3 | a-t-il pris en compte l'évolution technique des protocoles ?                                                                                          | NC   | À évaluer | HTTPS et HTTP/2 dépendent du proxy TLS de l'hébergement (#134, `docs/installation.md`).                  |
| 3.4 | utilise-t-il un protocole d'échange adapté aux contenus transférés ?                                                                                  | NC   | C         | nginx compresse les fichiers du front en gzip (`nginx/default.conf`, #274) ; cache long sur `/assets/`.  |
| 3.5 | garantit-il la mise à disposition de mises à jour correctives pendant toute la durée de vie prévue des équipements et des logiciels liés au service ? | NC   | C         | Dependabot et processus de version (README, skill `release`).                                            |
| 3.6 | propose-t-il d'installer des mises à jour correctives indépendamment des mises à jour évolutives ?                                                    | NA   | NA        | Service web : pas d'installation chez l'utilisateur.                                                     |

### 4. Expérience et interface

| N°   | Critère                                                                                                                                       | 2025 | Déc. 2026 | Preuve ou raison                                                                                                                                                |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4.1  | est-il utilisable via une connexion bas débit ?                                                                                               | C    | C         | 100 à 200 Ko compressés par page (hors tuiles de carte). Utilisable en 3G.                                                                                      |
| 4.2  | comporte-t-il uniquement des éléments animations, vidéos et sons dont la lecture automatique est désactivée ?                                 | NA   | NA        | Aucune animation, vidéo ni son.                                                                                                                                 |
| 4.3  | affiche-t-il uniquement des contenus sans défilement de page infini ?                                                                         | NC   | C         | Listes paginées, 10 éléments par page (réseaux, comptes). Pas de défilement infini.                                                                             |
| 4.4  | optimise-t-il le parcours de navigation pour chaque fonctionnalité principale ?                                                               | NC   | NC        | Pas d'analyse des parcours réels (pas d'outil de mesure d'usage, choix voulu).                                                                                  |
| 4.5  | permet-il à l'utilisateur de décider de l'activation d'un service tiers ?                                                                     | NC   | C         | Bouton « Afficher la carte » : les tuiles OpenStreetMap ne se chargent qu'après ce clic (#281).                                                                 |
| 4.6  | utilise-t-il majoritairement des composants fonctionnels natifs du système d'exploitation, du navigateur ou du langage utilisé ?              | NC   | C         | Composants natifs : `dialog`, `select`, cases à cocher, champs HTML. Pas de bibliothèque d'interface.                                                           |
| 4.7  | utilise-t-il uniquement du contenu vidéo, audio et animé porteur d'informations ?                                                             | NA   | NA        | Aucune vidéo ni son.                                                                                                                                            |
| 4.8  | utilise-t-il du texte ou de l'image au lieu de contenu vidéo, audio ou animé lorsque cela est possible ?                                      | C    | C         | Texte et images fixes ; la carte est doublée d'une liste.                                                                                                       |
| 4.9  | permet-il de mettre en pause les animations, défilement ou clignotement ?                                                                     | C    | NA        | Aucune animation ni défilement automatique. L'évaluation 2025 l'avait noté C ; NA est plus juste, le contenu n'a pas changé.                                    |
| 4.10 | utilise-t-il majoritairement des polices de caractères du système d'exploitation ?                                                            | C    | C         | Polices du système : Verdana, Geneva, Tahoma, sans-serif (`front/src/assets/main.css`). Aucune police téléchargée.                                              |
| 4.11 | limite-t-il les requêtes serveur lors de la saisie utilisateur ?                                                                              | C    | C         | Recherches de commune et de réseau : une requête après 300 ms sans frappe (`CommuneSearch.vue`, `NetworkPicker.vue`).                                           |
| 4.12 | informe-t-il l'utilisateur du format de saisie attendu avant sa validation ?                                                                  | NC   | NC        | Le format attendu n'est pas annoncé avant validation pour tous les champs (seuls l'image et le mot de passe le sont).                                           |
| 4.13 | vérifie-t-il les saisies et les formats de données obligatoires à la soumission d'un formulaire sans requête serveur lorsque c'est possible ? | NC   | C         | Contrôles dans le navigateur avant envoi : `required`, `type=email`, choix d'une région ou d'un réseau (formulaire de compte, `front/src/modules/user/views/`). |
| 4.14 | informe-t-il l'utilisateur, avant le transfert, des poids et formats de fichier attendus ?                                                    | NA   | C         | Le champ image annonce « JPEG, PNG ou WebP, 5 Mo au plus » (`FormNetwork.vue`).                                                                                 |
| 4.15 | vérifie-t-il des limites de poids et de formats sur les fichiers pouvant être transmis par l'utilisateur ?                                    | NA   | C         | `accept` limite les formats ; le back vérifie la signature et 5 Mo (`minio/image-type.ts`).                                                                     |
| 4.16 | indique-t-il à l'utilisateur que l'utilisation d'une fonctionnalité a des impacts environnementaux importants ?                               | NC   | NC        | Aucune fonction n'affiche son impact.                                                                                                                           |
| 4.17 | propose-t-il des notifications uniquement lorsque c'est nécessaire ?                                                                          | C    | C         | Aucune notification.                                                                                                                                            |
| 4.18 | permet-il à l'utilisateur de contrôler les notifications qu'il reçoit ?                                                                       | NA   | NA        | Aucune notification.                                                                                                                                            |
| 4.19 | fournit-il à l'utilisateur un moyen de contrôle sur ses contenus et ses services afin de réduire les impacts environnementaux ?               | NC   | NC        | Pas de réglage pour réduire les contenus chargés.                                                                                                               |

### 5. Contenus

| N°  | Critère                                                                                                            | 2025 | Déc. 2026 | Preuve ou raison                                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------ | ---- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 5.1 | utilise-t-il un format de fichier adapté au contenu et au contexte de visualisation de chaque image ?              | NC   | NC        | Images du site en WebP (cette PR). Mais les images envoyées pour un réseau sont gardées telles quelles (JPEG ou PNG). Prévu : réduction dans le navigateur (ADR 0008, image). |
| 5.2 | propose-t-il des images dont le niveau de compression est adapté au contenu et au contexte de visualisation ?      | NC   | NC        | Même raison que 5.1 pour les images envoyées. Images du site : WebP qualité 65 à 90.                                                                                          |
| 5.3 | utilise-t-il un format de fichier adapté au contenu et au contexte de visualisation pour chaque vidéo ?            | NA   | NA        | Pas de vidéo.                                                                                                                                                                 |
| 5.4 | propose-t-il des vidéos dont le niveau de compression est adapté au contenu et au contexte de visualisation ?      | NA   | NA        | Pas de vidéo.                                                                                                                                                                 |
| 5.5 | utilise-t-il un format de fichier adapté au contenu et au contexte d'écoute de chaque contenu audio ?              | NA   | NA        | Pas d'audio.                                                                                                                                                                  |
| 5.6 | propose-t-il des contenus audio dont le niveau de compression est adapté au contenu et au contexte d'écoute ?      | NA   | NA        | Pas d'audio.                                                                                                                                                                  |
| 5.7 | utilise-t-il un format de fichier adapté au contenu et au contexte d'utilisation pour chaque document ?            | NA   | NA        | Pas de document à télécharger (MVP).                                                                                                                                          |
| 5.8 | propose-t-il des documents dont le niveau de compression est adapté au contenu et au contexte d'utilisation ?      | NA   | NA        | Pas de document à télécharger (MVP).                                                                                                                                          |
| 5.9 | a-t-il une stratégie d'archivage et de suppression, automatiques ou manuelles, des contenus obsolètes ou périmés ? | NC   | NC        | Pas de règle d'archivage des contenus périmés (réseaux inactifs gardés).                                                                                                      |

### 6. Frontend

| N°   | Critère                                                                                                                                                 | 2025 | Déc. 2026 | Preuve ou raison                                                                                                                                               |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 6.1  | s'astreint-il à un poids maximum par écran ?                                                                                                            | NC   | C         | Budget : 250 Ko compressés par page hors tuiles (section « Budget »). Toutes les pages le tiennent.                                                            |
| 6.2  | s'astreint-il à une limite de requêtes par écran ?                                                                                                      | NC   | C         | Budget : 30 requêtes par page hors tuiles. Toutes les pages le tiennent.                                                                                       |
| 6.3  | utilise-t-il des mécanismes de mises en cache pour la totalité des contenus transférés dont il a le contrôle ?                                          | NC   | C         | `/assets/` en `max-age=31536000, immutable`, `index.html` en `no-cache` (`nginx/default.conf`).                                                                |
| 6.4  | a-t-il mis en place des techniques de compression sur la totalité des ressources transférées dont il a le contrôle ?                                    | NC   | NC        | gzip dans nginx pour les fichiers du front (JS, CSS, HTML, SVG, #274). Pas pour l'API (`/api/` : `gzip off`, voulu contre l'attaque BREACH) : pas la totalité. |
| 6.5  | affiche-t-il majoritairement des éléments graphiques et des médias dont les dimensions d'origine correspondent aux dimensions du contexte d'affichage ? | C    | C         | Image d'accueil réduite de 4143 px à 900 px ; icônes d'en-tête de 512 px à 48 et 80 px (cette PR).                                                             |
| 6.6  | propose-t-il un mécanisme de chargement progressif pour les éléments graphiques et les médias le nécessitant ?                                          | NC   | C         | `loading="lazy"` sur les logos du pied de page et des réseaux.                                                                                                 |
| 6.7  | se limite-t-il au chargement des composants utilisés au sein des bibliothèques lorsque cela est possible ?                                              | NA   | C         | Une page = un fichier JS chargé à la demande (routes en `import()`) ; Leaflet seulement sur `/carte`.                                                          |
| 6.8  | évite-t-il de déclencher le chargement de ressources et de contenus inutilisés pour chaque fonctionnalité ?                                             | NC   | C         | Même mécanisme : une page ne charge que son code. L'éditeur de texte (parité) sera chargé à la demande (ADR 0008).                                             |
| 6.9  | utilise-t-il un stockage côté client de certaines ressources afin d'éviter des échanges réseaux inutiles ?                                              | NC   | C         | Fichiers versionnés gardés un an par le navigateur (cache HTTP, voir 6.3).                                                                                     |
| 6.10 | restreint-il l'usage des capteurs des terminaux utilisateur au besoin du service plutôt qu'en permanence ?                                              | NC   | NA        | Aucun capteur utilisé (ni position, ni caméra).                                                                                                                |
| 6.11 | héberge-t-il les ressources statiques transférées dont il est l'émetteur sur un même domaine ?                                                          | NC   | C         | Front, API (`/api`) et images (`/image`) sur le même domaine, derrière nginx. Seules les tuiles de carte viennent d'ailleurs.                                  |

### 7. Backend

| N°  | Critère                                                                                                 | 2025 | Déc. 2026 | Preuve ou raison                                                                                                                |
| --- | ------------------------------------------------------------------------------------------------------- | ---- | --------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 7.1 | a-t-il recours à un système de cache serveur pour les données les plus utilisées ?                      | NA   | NA        | Peu de données ; pas de cache serveur nécessaire.                                                                               |
| 7.2 | est-il configuré pour transmettre depuis le serveur des contenus compressés au client qui les accepte ? | NA   | C         | gzip dans nginx pour les fichiers du front, avec `gzip_vary` (#274). Pas pour l'API (BREACH, voir 6.4).                         |
| 7.3 | définit-il des durées de conservation sur les données et documents qui le nécessitent ?                 | NA   | NC        | Sessions : 8 h d'inactivité, 7 jours au plus. Mot de passe temporaire : 7 jours. Journal des actions : 12 mois. Mais pas encore de durée pour les comptes inactifs ni pour les sauvegardes : le CIVAM doit les donner (#409). |
| 7.4 | archive-t-il ou supprime-t-il les données et documents après expiration de leur durée de conservation ? | NA   | C         | Le journal est purgé au démarrage puis chaque jour, après 12 mois (`back/src/journal/journal.service.ts`). Les sessions expirées sont supprimées à la connexion suivante. |
| 7.5 | informe-t-il l'utilisateur d'un traitement en cours en arrière-plan ?                                   | NA   | NA        | Pas de traitement en arrière-plan.                                                                                              |

### 8. Hébergement

| N°   | Critère                                                                                                                             | 2025 | Déc. 2026 | Preuve ou raison                                                                                                  |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------- | ---- | --------- | ----------------------------------------------------------------------------------------------------------------- |
| 8.1  | utilise-t-il un hébergement signataire du Code de Conduite européen sur les Datacentres ?                                           | C    | À évaluer | Hébergement de recette pas encore choisi (#134). L'application actuelle est chez OVHcloud, conforme sur ce point. |
| 8.2  | utilise-t-il un hébergement ayant une démarche de réduction de son impact écologique ?                                              | C    | À évaluer | Hébergement de recette pas encore choisi (#134). L'application actuelle est chez OVHcloud, conforme sur ce point. |
| 8.3  | utilise-t-il un hébergement qui fournit une politique de gestion durable des équipements ?                                          | C    | À évaluer | Hébergement de recette pas encore choisi (#134). L'application actuelle est chez OVHcloud, conforme sur ce point. |
| 8.4  | utilise-t-il un hébergement qui fournit des indicateurs d'impacts environnementaux liés à son activité ?                            | C    | À évaluer | Hébergement de recette pas encore choisi (#134). L'application actuelle est chez OVHcloud, conforme sur ce point. |
| 8.5  | utilise-t-il un hébergement dont le PUE (Power Usage Effectiveness) est communiqué ?                                                | C    | À évaluer | Hébergement de recette pas encore choisi (#134). L'application actuelle est chez OVHcloud, conforme sur ce point. |
| 8.6  | utilise-t-il un hébergement dont son WUE (Water Usage Effectiveness) est communiqué ?                                               | C    | À évaluer | Hébergement de recette pas encore choisi (#134). L'application actuelle est chez OVHcloud, conforme sur ce point. |
| 8.7  | utilise-t-il un hébergement dont la consommation d'électricité est majoritairement d'origine renouvelable ?                         | C    | À évaluer | Hébergement de recette pas encore choisi (#134). L'application actuelle est chez OVHcloud, conforme sur ce point. |
| 8.8  | utilise-t-il un hébergement dont la localisation géographique est en cohérence avec celle de ses utilisateurs et de ses activités ? | C    | À évaluer | Hébergement de recette pas encore choisi (#134). L'application actuelle est chez OVHcloud, conforme sur ce point. |
| 8.9  | héberge-t-il de façon distincte les données « chaudes » et « froides » ?                                                            | C    | À évaluer | Hébergement de recette pas encore choisi (#134). L'application actuelle est chez OVHcloud, conforme sur ce point. |
| 8.10 | duplique-t-il les données uniquement lorsque cela est nécessaire ?                                                                  | NA   | NA        | Dépend du contrat d'hébergement.                                                                                  |
| 8.11 | utilise-t-il une redondance uniquement lorsque cela est nécessaire ?                                                                | NA   | NA        | Une seule machine, pas de redondance.                                                                             |
| 8.12 | utilise-t-il un hébergement qui récupère la chaleur fatale produite par les serveurs ?                                              | C    | À évaluer | Hébergement de recette pas encore choisi (#134). L'application actuelle est chez OVHcloud, conforme sur ce point. |

## Déclaration d'écoconception (RGESN 2024)

Champs de l'outil de déclaration (`docs/heritage/rgesn-2024-outil-declaration.xlsx`, onglet « Score d'avancement »). Le PDF officiel se génère avec cet outil : à faire pour le rapport.

| Champ                       | Valeur                                                          |
| --------------------------- | --------------------------------------------------------------- |
| Nom du service évalué       | Solalim (nouvelle version, Vue et NestJS)                       |
| Échantillon                 | Accueil, Réseaux, Fiche réseau, Carte, Connexion, Aide, Comptes |
| Entité qui évalue           | Binôme du PFE Polytech Montpellier, pour le CIVAM Occitanie     |
| Responsable de l'évaluation | Wassim Ben Nacef                                                |
| Date                        | 19 décembre 2026                                                |
| Score NumÉcoDiag            | 60 % (application actuelle : 32 %)                              |
| Prochaine évaluation        | Février 2027, sur la version du MVP en recette                  |

Engagements : budget par page (ci-dessus), pas de police téléchargée, pas de bibliothèque d'interface, code chargé page par page, services tiers seulement sur la page qui en a besoin.

## Plan d'action

| Action                                                   | Critères       | Pour             | Suivi                        |
| -------------------------------------------------------- | -------------- | ---------------- | ---------------------------- |
| Compresser les réponses (gzip) dans nginx                | 3.4, 6.4, 7.2  | Agent M          | Fait (#274)                  |
| Mesurer les pages en CI avec un budget                   | 1.11, 6.1, 6.2 | Agent W          | Fait (#147, partie 2c)       |
| Bouton « Afficher la carte » avant de charger les tuiles | 4.5            | Agent W          | Fait (#281)                  |
| Lier cette déclaration depuis le site (pied de page)     | 1.12           | Agent W          | Fait (#147, partie 2b)       |
| Réduire les images envoyées dans le navigateur           | 5.1, 5.2       | Agent W          | ADR 0008 (parité)            |
| Donner une durée au journal des actions                  | 7.4            | Agent M          | Fait : 12 mois (ADR 0005)    |
| Donner une durée aux comptes inactifs et aux sauvegardes | 7.3            | CIVAM            | À décider (#409)             |
| Tester sur un terminal de 5 ans                          | 1.5            | Wassim et Marius | Test humain du MVP (#151)    |
| Choisir l'hébergement et remplir la section 8            | 8.x, 3.3       | Marius           | #134                         |
