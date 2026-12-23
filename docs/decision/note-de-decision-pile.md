# Note de décision : la pile technique de Solalim

Date : 17 décembre 2026, mise à jour le 22 décembre 2026 (état du code `development` ce jour-là). Auteurs : Marius Poirier et Wassim Ben Nacef (brouillon de l'agent W, tâche T34, à relire par Marius et Wassim).
Destinataire : Sabine Delcourt (CIVAM Occitanie). Copie : Bastien Ducruezet (Groupe ISIA), Lysiane Lopez (Polytech).
Date d'envoi prévue : au plus tard le 15 janvier 2027. Après cette date, la pile est figée jusqu'à la fin du PFE.

## 1. Ce que nous devons décider

Solalim existe déjà. L'application en production est écrite en Django (Python) et jQuery, et elle tourne chez OVH. L'an dernier, une autre équipe a commencé une nouvelle version (le « POC ») avec d'autres outils. Le POC ne gère que les réseaux, sans comptes ni droits, et il n'a jamais été mis en recette.

Nous devons choisir sur quelle base nous construisons le MVP du 12 février 2027 : la gestion nationale (admin national, admin régional, référent de réseau), puis la reprise des fonctions actuelles.

Nous proposons de **garder la pile du POC**. La suite de cette note explique pourquoi, ce que cela coûte et ce qui peut mal tourner.

## 2. Le besoin

- Passer d'une application régionale (Occitanie) à une application nationale : 18 régions, des admins par région, des référents par réseau.
- Ne rien perdre : les 66 fonctions de l'application actuelle doivent toutes exister à la fin (`docs/heritage/inventaire-existant.md`). Le MVP n'en couvre qu'une partie ; les autres reviennent une à une après le MVP.
- Des personnes peu à l'aise avec l'informatique utilisent l'outil : pages simples, aide sur chaque page, accessibilité (RGAA).
- Peu de moyens : une seule petite machine, pas de service payant, peu d'énergie consommée (RGESN).
- Une équipe d'étudiants qui change chaque année : le code doit être facile à reprendre.

## 3. Les critères

| Critère | Question posée |
|---|---|
| Délai | Peut-on livrer le MVP le 12 février 2027 ? |
| Reprise | Une nouvelle équipe peut-elle reprendre le code l'an prochain ? |
| Sécurité | Les comptes, les mots de passe et les droits sont-ils bien protégés ? |
| Accessibilité | Peut-on tenir le RGAA sur chaque page ? |
| Sobriété | Le site reste-t-il léger (RGESN) ? |
| Coût | Combien coûte l'hébergement et l'entretien ? |
| Aucune régression | Toutes les fonctions actuelles peuvent-elles revenir ? |

## 4. Les options comparées

**Option A : continuer le POC.** Front Vue 3 et Vite (une application d'une page, servie par nginx), back NestJS 12 (TypeScript), base PostgreSQL avec Prisma, images dans un stockage compatible S3 (MinIO), le tout dans Docker.

**Option B : faire évoluer l'application actuelle.** Garder Django et jQuery, ajouter les régions et les nouveaux rôles dans le code en production.

**Option C : repartir d'une autre pile.** Par exemple un framework tout-en-un (Nuxt, Laravel ou Django avec un front moderne).

Les notes de la colonne A disent ce qui **existe** et ce qui est **seulement prévu**. Les deux ne valent pas la même chose.

| Critère | A : POC | B : app actuelle | C : autre pile |
|---|---|---|---|
| Délai | Le socle tourne déjà, avec ses tests : gestion des réseaux, contrôles automatiques à chaque changement, lancement en conteneurs. Les comptes, les rôles et les droits sont **codés** et fusionnés (contrôle du 22 décembre). Le parcours national attend le choix de Sabine. | Toutes les fonctions existent. Il faut d'abord comprendre le code avant de le changer ; nous ne le connaissons pas encore. | Tout est à écrire. En 8 semaines, c'est le plus long des trois chemins, même si C reprend des outils proches de A. |
| Reprise | Un seul langage (TypeScript), tests et décisions écrites dans le dépôt. | Deux langages (Python, JavaScript avec jQuery). L'inventaire relève 9 anomalies à ne pas reproduire (inventaire, section 5). | Dépend des outils choisis. |
| Sécurité | **Codée** (contrôle du 22 décembre) : sessions en base, mots de passe protégés de façon lente (hachés avec `scrypt`), toute route fermée par défaut, droits par rôle et par région, limite d'essais de connexion (ADR 0005). Des contrôles de sécurité restent à faire avant la livraison. | **En service** : l'authentification de Django marche déjà. À revoir : les droits pour le national, et 3 anomalies de sécurité relevées (inventaire, section 5, points 3 à 5). | Dépend des outils choisis. |
| Accessibilité | Pages neuves, contrôlées une par une ; un test automatique (axe) contrôle 11 pages du MVP à chaque changement, et ne bloque que les erreurs graves. L'audit à la main reste à faire. | Audit RGAA de l'an dernier : 70 cases « non conforme » (un critère sur un groupe de pages), pour 106 critères et 10 groupes de pages (`docs/heritage/audit-rgaa-existant.csv`). | Pages neuves aussi. |
| Sobriété | Les 7 pages mesurées pèsent 99 à 200 Ko une fois compressées, tuiles de carte exclues (`docs/qualite/eco-conception.md`). Un test automatique (`page-weight`) refuse l'une de ces 7 pages si elle dépasse 250 Ko ; il était vert sur `development` le 22 décembre. Le 17 décembre, la note donnait 75 Ko : ce chiffre était trop bas. | Score NumÉcoDiag de 32 % au début du PFE 2025 (le fichier de calcul fait foi, `docs/qualite/eco-conception.md`). | Dépend des outils choisis. |
| Hébergement | Une machine avec Docker. Pas de licence. | Déjà hébergée chez OVH. Pas de licence. | Une machine. Pas de licence pour les outils libres. |
| Aucune régression | **Point à surveiller** : 57 fonctions sur 66 ne sont pas dans le MVP. Une grande partie est maintenant codée, derrière un drapeau éteint (`FEATURE_PARITE`). Elles ne sont pas encore testées par un humain, donc la parité n'est pas livrée. Les écarts restants sont suivis dans des tâches du projet. | **Point fort** : rien à réécrire. | **Point faible** : les 66 fonctions sont à réécrire. |

## 5. Le choix : option A, la pile du POC

Raisons :

1. **Le délai.** Le MVP est le 12 février 2027. Le socle du POC marche déjà et il est testé. Les comptes, rôles et droits sont codés (ADR 0005).
2. **Le national change le modèle.** Les régions, l'admin régional et le référent touchent presque toutes les données. Dans l'option A, ce changement se fait dans un code que nous connaissons et qui a des tests. Dans l'option B, il se ferait dans un code que nous devons d'abord apprendre.
3. **La reprise par les équipes suivantes.** Un seul langage (TypeScript), des tests à chaque changement, des décisions écrites.
4. **Les obligations du PFE.** RGAA et RGESN sont plus simples à tenir sur des pages neuves que sur des pages anciennes.

Ce que nous ne faisons pas : nous ne reprenons pas les données de l'application actuelle (hors périmètre de la lettre de mission). Le nouveau modèle reste compatible avec l'ancien (adhésion par réseau, rôles cumulables, historique) pour qu'une reprise reste possible plus tard.

## 6. Les coûts

- **Développement.** Le MVP tient dans le plan (8 semaines, deux étudiants). Les 57 fonctions hors MVP (étape « parité ») sont en grande partie codées derrière un drapeau éteint. Elles seront testées après le MVP, sans date de livraison fixée.
- **Hébergement de la recette.** Une machine avec Docker. Mémoire à mesurer en recette : le back seul demande 512 Mo (calcul des mots de passe, ADR 0005). Lieu : OVH si le CIVAM donne l'accès, sinon un serveur de Polytech.
- **Entretien.** Mises à jour des briques logicielles : un robot de GitHub (Dependabot) les propose chaque semaine. Pas de licence payante.

## 7. Les risques

| Risque | Effet | Ce que nous faisons |
|---|---|---|
| La parité est longue | Pendant un temps, deux applications coexistent : l'actuelle garde les commandes, la nouvelle fait la gestion nationale. | Ordre de reprise fixé (`docs/plan/README.md`, étape 2). Rien n'est retiré de l'application actuelle. |
| MinIO n'a plus de mises à jour de sécurité | Faille possible sur le stockage des images. | Le stockage n'est pas exposé sur Internet. Choix d'un autre stockage S3 quand l'hébergeur est connu (ADR 0004, issue #83). |
| L'hébergement de la recette n'est pas prêt | Pas de démo en ligne le 12 février. | Repli : serveur de Polytech, puis démo sur le poste de Marius. |
| Une équipe suivante ne connaît pas NestJS ou Vue | Reprise plus lente. | Guide d'installation, documentation technique, ADR, tests. Outils très répandus. |
| Le parcours national n'est pas encore choisi | Les écrans du parcours peuvent changer. | Les trois options sont écrites (`docs/plan/parcours-national-options.md`). Nous attendons votre choix au plus tard le 11 janvier. Sans réponse le 18 janvier, nous appliquons l'option A. |

## 8. Ce que nous vous demandons

- Votre accord sur l'option A, ou vos questions, **avant le 15 janvier 2027**.
- L'accès à l'hébergement OVH pour la recette, si c'est possible.

## Mots techniques

| Mot | Sens |
|---|---|
| POC | Première version d'essai, faite par l'équipe de l'an dernier. |
| MVP | Première version utile, livrée le 12 février 2027. |
| Recette | Serveur de test, où vous essayez l'application avant une mise en service. |
| Parité | Étape après le MVP : reprendre une à une les fonctions de l'application actuelle. |
| Front, back | La partie affichée dans le navigateur (front) et la partie sur le serveur (back). |
| Vue, Vite, NestJS, Django | Outils pour écrire ces deux parties. |
| PostgreSQL, Prisma | La base de données et l'outil qui la décrit. |
| MinIO, S3 | Le stockage des images des réseaux. |
| Docker | Outil qui lance l'application de la même façon sur toute machine. |
| ADR | Fiche qui écrit une décision technique et ses raisons (dossier `docs/adr/`). |
| RGAA | Référentiel d'accessibilité pour les personnes handicapées. |
| RGESN, NumÉcoDiag | Référentiel et outil de mesure de l'éco-conception. |
| `scrypt` | Méthode qui protège les mots de passe de façon lente (on les « hache » : on les change en une suite illisible, impossible à remettre en clair), pour freiner les attaques. |

## Références

- ADR 0001 : une application d'une page à la place du rendu serveur maison (`docs/adr/0001-spa-instead-of-home-made-ssr.md`).
- ADR 0002 : retrait de Cypress (`docs/adr/0002-remove-cypress.md`).
- ADR 0003 : contrôle du titre des PR en CI (`docs/adr/0003-commitlint-on-pr-title.md`).
- ADR 0004 : image MinIO construite depuis les sources (`docs/adr/0004-minio-image-from-source.md`).
- ADR 0005 : authentification, rôles et adhésions (`docs/adr/0005-authentication-roles-and-memberships.md`).
- ADR 0006 : tests de bout en bout avec Playwright (`docs/adr/0006-playwright-end-to-end-tests.md`).
- ADR 0008 : commandes, produits et achats (`docs/adr/0008-orders-products-and-purchases.md`).
- ADR 0009 : e-mails (`docs/adr/0009-emails.md`).
- Inventaire de l'application actuelle (`docs/heritage/inventaire-existant.md`).
- Plan de travail (`docs/plan/README.md`).
