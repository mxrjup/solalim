# Note de décision : la pile technique de Solalim

Date : 17 décembre 2026. Auteurs : Marius Poirier et Wassim Ben Nacef (brouillon de l'agent W, tâche T34, à relire par Marius et Wassim).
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

| Critère | A : POC | B : app actuelle | C : autre pile |
|---|---|---|---|
| Délai | Bon. Le socle tourne déjà : CI, tests, Docker, CRUD des réseaux. Le modèle des comptes et des droits est écrit (ADR 0005). | Moyen. Toutes les fonctions existent, mais il faut lire un code sans tests avant de le changer. | Mauvais. Tout est à refaire en 8 semaines. |
| Reprise | Bon. TypeScript des deux côtés, tests et documentation dans le dépôt, décisions écrites (ADR). | Faible. Peu de tests, jQuery, des anomalies connues (inventaire, section 5). | Dépend de la pile choisie. |
| Sécurité | Bon. Sessions en base, mots de passe `scrypt`, refus par défaut sur toutes les routes, limite d'essais (ADR 0005). | Moyen. L'authentification Django est solide, mais les droits sont à revoir pour le national. | Dépend de la pile choisie. |
| Accessibilité | Bon. Composants Vue contrôlés page par page, tests automatiques prévus (axe-core). | Faible. Un audit RGAA de l'app actuelle existe (`docs/heritage/audit-rgaa-existant.csv`) ; beaucoup de pages sont à reprendre. | Dépend de la pile choisie. |
| Sobriété | Bon. Toutes les pages du front pèsent 75 Ko compressés (mesure du 17 déc). Un seul serveur Node, une base. | Moyen. Score NumÉcoDiag de 37 % au début du PFE 2025. | Dépend de la pile choisie. |
| Coût | Une petite machine avec Docker. Logiciels libres, pas de licence. | Hébergement OVH actuel. | Une machine. |
| Aucune régression | **Point faible.** 57 fonctions sur 66 sont à réécrire après le MVP. | Point fort : rien à réécrire. | Point faible : tout à réécrire. |

## 5. Le choix : option A, la pile du POC

Raisons :

1. **Le délai.** Le MVP est le 12 février 2027. Le socle du POC marche déjà et il est testé. Les décisions difficiles (comptes, rôles, droits) sont écrites dans l'ADR 0005.
2. **Le national change le modèle.** Les régions, l'admin régional et le référent touchent presque toutes les tables. Faire ce changement dans un code sans tests (option B) est plus risqué que de l'écrire dans un code testé.
3. **La reprise par les équipes suivantes.** Un seul langage (TypeScript), des tests à chaque changement, des décisions écrites.
4. **Les obligations du PFE.** RGAA et RGESN sont plus simples à tenir sur des pages neuves que sur des pages anciennes.

Ce que nous ne faisons pas : nous ne reprenons pas les données de l'application actuelle (hors périmètre de la lettre de mission). Le nouveau modèle reste compatible avec l'ancien (adhésion par réseau, rôles cumulables, historique) pour qu'une reprise reste possible plus tard.

## 6. Les coûts

- **Développement.** Le MVP tient dans le plan (8 semaines, deux étudiants). La reprise des 57 fonctions absentes vient ensuite, sans date (étape « parité »).
- **Hébergement de la recette.** Une machine avec Docker. Mémoire à mesurer en recette : le back seul demande 512 Mo (calcul des mots de passe, ADR 0005). Lieu : OVH si le CIVAM donne l'accès, sinon un serveur de Polytech.
- **Entretien.** Mises à jour des dépendances (Dependabot les propose chaque semaine). Pas de licence payante.

## 7. Les risques

| Risque | Effet | Ce que nous faisons |
|---|---|---|
| La parité est longue | Pendant un temps, deux applications coexistent : l'actuelle garde les commandes, la nouvelle fait la gestion nationale. | Ordre de reprise fixé (`docs/plan/README.md`, étape 2). Rien n'est retiré de l'application actuelle. |
| MinIO n'a plus de mises à jour de sécurité | Faille possible sur le stockage des images. | Le stockage n'est pas exposé sur Internet. Choix d'un autre stockage S3 quand l'hébergeur est connu (ADR 0004, issue #83). |
| L'hébergement de la recette n'est pas prêt | Pas de démo en ligne le 12 février. | Repli : serveur de Polytech, puis démo sur le poste de Marius. |
| Une équipe suivante ne connaît pas NestJS ou Vue | Reprise plus lente. | Guide d'installation, documentation technique, ADR, tests. Outils très répandus. |
| Le parcours national n'est pas encore choisi | Les écrans du parcours peuvent changer. | Trois options envoyées le 18 décembre. Sans réponse le 11 janvier, l'option A s'applique le 18 janvier. |

## 8. Ce que nous vous demandons

- Votre accord sur l'option A, ou vos questions, **avant le 15 janvier 2027**.
- L'accès à l'hébergement OVH pour la recette, si c'est possible.

## Références

- ADR 0001 : une application d'une page à la place du rendu serveur maison (`docs/adr/0001-spa-instead-of-home-made-ssr.md`).
- ADR 0002 : retrait de Cypress (`docs/adr/0002-remove-cypress.md`).
- ADR 0003 : contrôle du titre des PR en CI (`docs/adr/0003-commitlint-on-pr-title.md`).
- ADR 0004 : image MinIO construite depuis les sources (`docs/adr/0004-minio-image-from-source.md`).
- ADR 0005 : authentification, rôles et adhésions (`docs/adr/0005-authentication-roles-and-memberships.md`).
- Inventaire de l'application actuelle (`docs/heritage/inventaire-existant.md`).
- Plan de travail (`docs/plan/README.md`).
