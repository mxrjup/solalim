# Plan de travail Solalim : du 16 décembre 2026 au 26 février 2027

Version 2, écrite le 15 décembre 2026. Elle applique les 33 réponses de Marius et ses précisions du 15 décembre (lettre de mission, test à blanc, usage, garde-fous, plafonds). Version 2.1 (15 déc) : la revue du Claude de Wassim (PR #92) est intégrée. Marius l'a approuvée le 15 décembre ; le Claude de Wassim la relit (section I).

Ordre du document :

- 0. Vérifications et réponses de Marius
- A à I. Le plan
- J. Faits non vérifiés et décisions prises à la place de Marius

---

## 0. Vérifications et réponses

### 0.1 Ce que j'ai vérifié

Dépôt lu le 15 décembre (CLAUDE.md, README, docs, `.claude/`, `.github/`, schéma Prisma, routeur), GitHub par `gh api`, doc officielle de Claude Code (routines, environnements cloud, auto mode, barre d'état, coûts), documents de l'an dernier. Points clés :

- PR ouvertes : seulement #91 (Wassim, verrou du script cloud). #86 est fermée, #87 à #90 sont fusionnées.
- Issues ouvertes : #5, #6, #7, #8, #58, #72, #73, #74, #75, #83. #5, #6, #72 à #75 sont déjà corrigées par la PR #81 (preuves dans la v1, section 0.2).
- Sous-agents du dépôt : `accessibility-tester` est sur Haiku ; `code-reviewer` et `security-auditor` sont sur `inherit` (donc Opus quand la routine est sur Opus).
- Référentiel des communes : le paquet npm officiel `@etalab/decoupage-administratif` (v6.1.0, licence MIT) donne 37 590 communes avec code INSEE, département et région, et les régions (les 18 premières = 13 de métropole + 5 d'outre-mer). **Il ne donne pas les coordonnées GPS.** Les coordonnées viennent de l'API officielle `geo.api.gouv.fr` (champ `centre`) ou sont saisies par le référent (section C, T12).
- NestJS 12 : `@nestjs/core` 12.7.0 est la version `latest` sur npm ; `@nestjs/throttler` accepte NestJS 12.
- Inventaire de l'app actuelle (`inventaire_existant.md`) : 66 fonctions, 9 partielles, 57 absentes du nouveau dépôt. 9 anomalies de la production à ne pas reproduire (section 5 de l'inventaire).

### 0.2 Réponses de Marius (résumé)

| # | Sujet | Réponse |
|---|---|---|
| R1 | Règle de périmètre | **Aucune régression.** Toutes les fonctions de l'app actuelle (inventaire, 66 fonctions) restent ou reviennent. |
| R2 | Étapes | **3 étapes** : (1) MVP de la lettre, (2) parité avec l'app actuelle, (3) optionnels de la lettre. |
| R3 | Validation | Les agents vérifient l'étape eux-mêmes et la déclarent « prête ». Marius et Wassim testent **une fois** par étape, pas chaque jour. |
| R4 | Pas de pause | Pendant le test humain, les agents codent l'étape suivante. Un bug signalé par un humain passe avant tout. |
| R5 | Release | Quand le MVP est prêt : release `development` → `main` (Marius). Test humain sur cette version. La parité continue sur `development`. |
| R6 | Droits | Matrice : national = tout ; régional = ses régions ; référent = ses réseaux ; liste et détail publics. |
| R7 | Rôles | Modèle de l'app actuelle : adhésion par réseau, rôles cumulables (acheteur, candidat, producteur, référent, régulateur), historisée. Plus 2 rôles globaux : admin national, admin régional. Un admin régional peut avoir **plusieurs régions**. |
| R8 | Comptes du MVP | Admins et référents seulement, créés par un admin (mot de passe temporaire). Producteurs et acheteurs : étape parité. |
| R9 | Fin d'un compte | Désactiver (garde l'historique) + suppression définitive par l'admin national (RGPD). |
| R10 | Réseaux consolidés | CRUD + région + droits + référents + correctifs de l'audit + visible / actif + carte des réseaux. |
| R11 | Région d'un réseau | Déduite de la commune (référentiel officiel), comme l'app actuelle. 18 régions fixes. |
| R12 | Carte | Leaflet + tuiles OpenStreetMap, avec une liste accessible à côté. |
| R13 | Aide | Bouton « Aide » sur chaque page + page d'aide simple (public peu à l'aise avec l'informatique). Visite guidée facultative, jamais de pop-up obligatoire. Chaque PR de fonction ajoute son aide. |
| R14 | Données | Modèle compatible avec l'app actuelle. Pas de script de reprise des données. |
| R15 | Auth | Session PostgreSQL + cookie `httpOnly`. `scrypt` de Node, 12 caractères minimum. Limite d'essais de connexion. |
| R16 | NestJS 12 | Tout de suite, avant l'authentification. |
| R17 | E-mails | Aucun e-mail avant l'étape parité. Pas de contact avec l'expert technique (décision de Marius, 15 déc) : l'envoi se règle par variables d'environnement. |
| R18 | Tests de bout en bout | Playwright dans GitHub Actions (Docker Compose). |
| R19 | Jeu d'essai | Fictif et réaliste : 18 régions dont 3 actives, 25 réseaux, 1 admin national, 3 régionaux, 20 référents. Relu par Sabine. |
| R20 | Documents | Docs de l'an dernier dans `docs/heritage/` (sans images PNG ni comptes rendus). Brouillons PFE dans `docs/pfe/`. Doc technique en Markdown. |
| R21 | Agents | Routines toutes les 2 h (M heures paires, W heures impaires), **créées dans le projet claude.ai** (elles tournent comme des fils du projet). Revue lancée par l'ouverture d'une PR si l'outil le permet. Tout sur Opus 5.5 ; sous-agents sur Sonnet ou Haiku. |
| R22 | Approbation | Repli en 3 niveaux si l'outil refuse (D.8). Ruleset `development` : Marius décoche « branche à jour obligatoire ». |
| R23 | Message du lundi | Issue « Suivi hebdomadaire » + **brouillon Gmail** dans la boîte de Marius (À : Sabine ; Cc : Bastien). Marius clique Envoyer. Jamais d'envoi automatique. |
| R24 | Recette | OVH si ouvert. Sinon serveur de Polytech (admin réseau de l'école) + nom de domaine de Marius. Sinon démo sur le poste de Marius. |
| R25 | Planning | Pas de visio les 21 et 28 déc. Options du parcours national par e-mail le 18 déc. Reprise le 4 jan. Choix au plus tard le 11 jan, sinon option A le 18 jan. Note de décision prête le 8 jan, envoyée au plus tard le 15. Tutrice toutes les 2 semaines. |
| R27 | Lettre de mission | Le plan prime. La lettre a été mise à jour le 15 déc pour suivre ce plan (admin régional sur plusieurs régions, parité sans date, optionnels après la parité, usage des agents d'IA). |
| R26 | Validation du plan | Marius a approuvé le plan. Wassim, code owner de tout le dépôt et coresponsable du plan, le fait relire par son Claude puis l'approuve : son accord est nécessaire. |

---

## A. Résumé

- **Objectif** : (1) livrer le MVP de la lettre le 12 février 2027 au plus tard ; (2) puis atteindre la parité avec l'app actuelle (aucune régression) ; (3) puis les optionnels de la lettre, avec l'accord écrit de Sabine. Rapport, poster et fiche le 22 février.
- **Étapes et portes** : chaque étape finit par une vérification des agents (« étape prête »), puis **un** test par Marius et Wassim. Les agents ne s'arrêtent jamais : ils passent à l'étape suivante pendant le test, et les bugs des humains passent en premier. Avant la release v1.0.0, une tâche de parité qui ajoute une route ou un écran reste derrière un drapeau éteint (D.2 règle 3).
- **Jalons** : J1 note de décision (15 jan) ; J2 socle en recette (29 jan) ; J3 parcours national (8 fév) ; J4 MVP livré (12 fév) ; J5 rapport, poster, fiche (22 fév). Plus 2 jalons sans date : « Étape 2 : parité » et « Étape 3 : optionnels ».
- **Méthode** : deux agents cloud (M = back, auth, données, infra, CI ; W = front, écrans, aide, RGAA, RGESN, e2e). Revue croisée. File de travail = issues GitHub. Routines dans le projet claude.ai toutes les 2 h, plus une routine de revue lancée par les PR.
- **Chemin critique du MVP** : NestJS 12 (T09) → ADR auth (T10) → modèle de données (T11) → sessions (T14) → droits (T16) et comptes (T17) → écrans (T18 à T23) → e2e (T33a à T33c) → recette (T43) → parcours national (T45 à T50) → MVP prêt (T56) → release (T57).
- **Fin estimée** (estimation, section B) : MVP prêt vers le **25-30 janvier** (estimation ; le parcours national attend le choix de Sabine) et **au plus tard le 3 février** (date limite de T56). Test humain du 3 au 10 février, livraison le 12 février. Parité finie vers le **15-25 février** si le quota Pro tient sur Opus. Les e-mails de la parité attendent le contact de l'expert.
- **3 plus gros risques** : (1) l'outil refuse l'approbation ou la fusion par un agent (test T06) ; (2) le quota Pro ne tient pas avec tout sur Opus ; (3) l'hébergement de recette arrive tard.

---

## B. Calendrier

Ce calendrier est le rythme **minimum**. Les agents prennent la tâche prête suivante sans attendre la semaine prévue (règles de D.2).

| Semaine | But | Agent M (back, infra) | Agent W (front, qualité) | Démo du lundi | Actions humaines |
|---|---|---|---|---|---|
| S0 : 16-18 déc | Mettre en place | T02, T03, T07, T09 | T08 | — | Lettre (17 déc). Ruleset, routines, test du circuit (T06). Options du parcours à Sabine (18 déc). |
| S1 : 21-25 déc | ADR auth, données | T10, T11, T12, T25 | T24, T26, T27, T31 | — | Aucune. Les routines tournent. |
| S2 : 28 déc-1 jan | Connexion | T13, T14, T15, T32 | T18, T19, T30 | — | Aucune. |
| S3 : 4-8 jan | Comptes et droits | T16, T17, T22, T34 | T20, T21, T33a | 4 jan : connexion, comptes | Visio de reprise. Hébergement de recette (T41) au plus tard le 8 jan. |
| S4 : 11-15 jan | Réseaux, carte, recette | T28, T36 à T40, T42 | T23, T29, T33b | 11 jan : réseaux, carte | Note de décision (15 jan). Choix du parcours (11 jan). |
| S5 : 18-22 jan | Parcours national | T46, T47, T54 | T33c, T45, T48 | 18 jan : aide, installation | Déployer la recette (T43). |
| S6 : 25-29 jan | Socle en recette ; MVP prêt | T55, T56 | T49, T50, T51 | 25 jan : parcours national | Recette à Sabine (29 jan). Audit RGAA à la main par Wassim (T51b, 31 jan). |
| S7 : 1-5 fév | MVP prêt (T56, 3 fév) ; parité sans effet visible | T56, P00, P01, P02 | T52, T53 | 1 fév : MVP complet | Release v1.0.0 ; **test du MVP** (T57) du 3 au 10 fév. |
| S8 : 8-12 fév | MVP livré ; parité | parité | parité | 8 fév : parité (début) | Validation écrite de Sabine (12 fév). |
| S9 : 15-19 fév | Parité ; rapport | parité, R01, R03 | parité, R02, R04 | 15 fév : parité | Finir rapport et poster. |
| S10 : 22-26 fév | Rendus, soutenance | parité | parité | — | Rendus (22 fév). Soutenance (24-26 fév). |

**Estimation** (pas une mesure) : MVP = environ 50 PR d'agents ; parité = environ 45 PR. Je compte 2 à 3 PR fusionnées par agent et par jour. Le MVP sans le parcours national est fini vers le 10-15 janvier. Le parcours attend le choix de Sabine (au plus tard le 18 janvier) puis prend environ 6 jours : MVP prêt vers le 25-30 janvier. La parité commence dès qu'un agent n'a plus de tâche MVP prête (souvent mi-janvier) ; avant la release v1.0.0, elle se limite aux tâches sans effet visible ou derrière le drapeau `FEATURE_PARITE` (D.2 règle 3). Elle finit vers le 15-25 février. Ce qui limite : le quota Pro sur Opus, les attentes humaines, le temps de revue.

---

## C. Liste ordonnée des tâches

Format : titre (= titre de la PR) — propriétaire · jalon, date limite · dépend de · taille. Puis « Fait quand », « Vérifier », « Outils », « Fichiers ».

Commandes de contrôle (CC) : front `cd front && npx eslint . && npm run type-check && npx vitest run && npm run build` ; back `cd back && npx prisma generate && npx eslint "{src,apps,libs,test}/**/*.ts" && npx jest && npm run build`.

Règle commune à toutes les tâches avec un écran : la PR met à jour la page d'aide (R13).

### Étape 0 : mise en place (décembre)

**T01. Signer la lettre de mission** — humain (Marius, Wassim, Sabine) · J1, 17 déc.

**T02. `chore: ignore major PostgreSQL updates in Dependabot`** — agent:marius · J1, 18 déc · aucune · S
Fait quand : règle `ignore` des versions majeures de `postgres` dans `.github/dependabot.yml` ; PR #91 de Wassim relue (sous-agent `code-reviewer`) et approuvée ou commentée ; les 4 branches Dependabot orphelines listées pour un humain.
Vérifier : `ci-ok` ; `node --test .claude/hooks/hooks.test.mjs` pour #91.

**T03. Fermer les issues déjà corrigées** — agent:marius · J1, 18 déc · aucune · S (pas de PR)
Fait quand : #5, #6, #72, #73, #74, #75 fermées, chacune avec la preuve (fichier, ligne, test). #7 liée à T16, #8 à T17, #83 à T40, #58 à T09.

**T04. `docs: add the project plan and the agent protocol`** — cette session · J1, 17 déc · accord de Marius · M
Fait quand : `docs/plan/README.md` (sections A à J) ; `docs/plan/protocole-agents.md` (sections D et E, prompts sans adresse e-mail) ; `docs/heritage/` : backlog V2.4 en Markdown (copie `Fonctionnel/`), `inventaire-existant.md`, audit RGAA de l'existant (CSV), grilles NumÉcoDiag (remplie et vierge), outil de déclaration RGESN 2024. Pas d'images PNG, pas de comptes rendus. Wassim (code owner, coresponsable du plan) fait relire la PR par son Claude, puis l'approuve.

**T05. Créer labels, jalons et issues** — cette session · J1, 17 déc · T04 · S (pas de PR)
Fait quand : labels `agent:marius`, `agent:wassim`, `humain`, `humain:approve`, `humain:ok`, `status:ready`, `status:in-progress`, `status:review`, `status:blocked`, `schema`, `journal`, `bug`, `priorité`, `étape:mvp`, `étape:parité`, `étape:optionnels` ; 7 jalons (J1 à J5, « Étape 2 : parité », « Étape 3 : optionnels ») ; une issue par tâche, **dans l'ordre de ce plan**, avec « Bloquée par #… » et, si besoin, « Pas avant : <date> » ; issues de service « Journal de l'agent M », « Journal de l'agent W », « Suivi hebdomadaire » (épinglée).
Repli : si le proxy refuse une création, `scripts/plan-to-github.sh` que Marius lance une fois.

**T06. Régler le dépôt et les routines, puis tester le circuit** — humain (Marius 30 min, Wassim 20 min) · J1, 18 déc · T04, T05
Fait quand : les 16 contrôles de D.10 sont verts ; ruleset `development` sans « branche à jour obligatoire » ; Wassim a son projet claude.ai avec `mxrjup/solalim` et son environnement (e-mail du 15 déc) ; les routines de la section E sont créées **dans chaque projet**, en pause ; « Lancer maintenant » sur chaque agent fait passer T07 par tout le circuit (PR, revue, approbation par l'autre agent, auto-merge) ; la routine de revue se lance bien à l'ouverture d'une PR ; puis les routines sont activées.
Repli si l'approbation est bloquée : D.8. Si la routine de revue ne se lance pas sur une PR : les routines de 2 h font la revue (étape 4 du prompt).

**T07. `chore: fix stale Claude Code rules, PR hooks and subagent models`** — agent:marius · J1, 18 déc · aucune · S · **première PR du circuit de test**
Fait quand : `.claude/rules/front.md` sans SSR ; `.claude/rules/back.md` sans `mapper`, avec `prisma migrate deploy` ; `HUSKY` et `CYPRESS_INSTALL_BINARY` retirés des scripts cloud ; test de hook n°8 corrigé ; hooks `pr-tests` et `pr-review` aussi sur `gh api … pulls` en POST ; `code-reviewer` et `security-auditor` passent en `model: sonnet` (`accessibility-tester` reste `haiku`) ; README et skill `release` disent `chore: release vX.Y.Z` ; le skill `prisma-migration` a une variante cloud (PostgreSQL 16 local, URL en variable d'environnement, pas de `.env`) ; ligne « Pièges » de `CLAUDE.md` sur `migrate dev` retirée ; `CLAUDE.md` gagne les lignes « Travail autonome : suivre `docs/plan/protocole-agents.md` » et « Un agent (cloud ou local) ne pose jamais le label `humain:ok` et n'élargit jamais ses propres droits » et, si le test D.10 n°1 échoue, le nom de branche `claude/<type>-<sujet>` ; `docs/claude-code.md` décrit les routines.
Vérifier : `node --test .claude/hooks/hooks.test.mjs` ; `ci-ok`.

**T07b. `tech: fail CI when a quality rule is weakened`** — agent:marius · J1, 20 déc · T07 · S
Fait quand : job `garde-fous` dans `ci.yml`, compris dans `ci-ok`, selon D.5 bis point 2 (chemins surveillés : `.github/` dont `CODEOWNERS` et `dependabot.yml`, `.claude/`, `scripts/`, configs ESLint, TypeScript, Vitest, Jest, commitlint) ; le job lit la timeline de la PR et n'accepte `humain:ok` que si l'événement `labeled` n'a pas de `performed_via_github_app` (posé à la main, pas par une session Claude) et est plus récent que le dernier commit ; tests du script sur des exemples (un `.skip` ajouté = rouge ; `humain:ok` posé par l'app `claude` = rouge) ; label `humain:ok` créé. Cette PR change `ci.yml` : un humain pose `humain:ok` à la main.
Outils : agent-skills:constraint-driven-development.

**T08. `docs: propose three options for the national journey`** — agent:wassim · J3, 18 déc · T04 · S
Fait quand : `docs/plan/parcours-national-options.md` : options A (ouvrir et piloter une région, défaut), B et C ; pour chacune : pour qui, étapes, écrans, données, effort, risques, lien avec le backlog V2.4 ; recommandation ; brouillon d'e-mail à Sabine en commentaire (label `humain`).

**T09. `tech: migrate the back to NestJS 12`** (ferme #58) — agent:marius · J1, 22 déc · aucune · M
Fait quand : NestJS 12 et ses paquets ; `@types/node` aligné sur Node 24 dans `back/` ; CC back vertes ; aucune règle affaiblie.
Vérifier : CC back ; job `docker` vert.
Outils : agent-skills:deprecation-and-migration, agent-skills:source-driven-development.

### Étape 1 : MVP — authentification, rôles, comptes (J2)

**T10. `docs: add ADR 0005 on authentication, roles and memberships`** — agent:marius · J2, 22 déc · T04 · M
Fait quand : l'ADR décide : session PostgreSQL + cookie (`httpOnly`, `SameSite=Lax`, `Secure` en recette), contrôle `Origin` ; `scrypt` et ses paramètres ; 12 caractères minimum ; limite d'essais ; création de compte par un admin ; désactivation et suppression RGPD ; **modèle des rôles compatible avec l'app actuelle** : rôles globaux (admin national, admin régional avec plusieurs régions) + adhésion par réseau (acheteur, candidat, producteur, référent, régulateur ; cumulables ; historisée avec `validFrom` / `validUntil`) ; matrice des droits (R6) ; contrat d'API complet (routes ; DTO d'entrée **et de réponse exacts** : forme de `GET /auth/me`, pagination `{ items, total, pageSize }` comme T25 pour toutes les listes, erreurs 400 par champ pour T27 ; codes 400/401/403/404/409/429) ; journalisation des connexions ; alternatives écartées.
Vérifier : l'agent W confirme que le contrat suffit pour les écrans ; `security-auditor` sur l'ADR.

**T11. `feat: add users, regions, memberships and communes to the data model`** — agent:marius · J2, 24 déc · T09, T10 · M · `schema`
Fait quand : modèles `User`, `Session`, `Region` (18 régions écrites par la migration, codes INSEE), `RegionAdmin` (liaison admin régional ↔ régions), `Commune` (code INSEE, nom, département, région, latitude, longitude facultatives), `NetworkMembership` (rôles cumulables, historisée), `JournalEntry` (date, auteur, action, cible ; sert aux connexions T14, à l'anonymisation T17 et au parcours national T47 ; les écrans du journal viennent en P24) ; `Network` gagne `communeId`, `latitude`, `longitude`, `shortDescription`, `visible`, `active` (le champ texte `location` est remplacé par la commune) ; une seule migration, créée avec le skill `prisma-migration`.
Vérifier : CC back ; la CI applique la migration sur base vide.

**T12. `feat: import the official list of French communes`** — agent:marius · J2, 28 déc · T11 · S
Fait quand : `npm run import-communes` (back) charge les communes depuis le paquet `@etalab/decoupage-administratif` (devDependency, MIT) et ajoute les coordonnées depuis `https://geo.api.gouv.fr/communes?fields=code,centre` quand le serveur a accès à Internet (sinon coordonnées vides : le référent place le réseau sur la carte) ; relançable sans doublon ; lancé par le job e2e et décrit dans le guide d'installation.
Vérifier : CC back ; test avec un petit extrait de données.

**T13. `feat: add a realistic seed and an admin creation command`** — agent:marius · J2, 30 déc · T12 · M
Fait quand : `npm run seed` crée le jeu d'essai de R19 (réseaux placés dans de vraies communes) sans doublon ; `npm run create-admin -- --email …` crée le premier admin national et affiche le mot de passe temporaire une fois ; `SEED_PASSWORD` dans `env.ts`, `.env.example` et le compose de développement (pas celui de production : ADR 0005, section 3).

**T14. `feat: add login, logout and current user endpoints with sessions`** — agent:marius · J2, 31 déc · T11 · M
Fait quand : `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` (rôles globaux et adhésions), `POST /auth/password` ; 401 avec un message unique ; compte désactivé = 401 ; mot de passe temporaire = seule route permise `POST /auth/password` ; contrôle `Origin` ; chaque connexion, réussie ou refusée, va dans `JournalEntry`.
Vérifier : CC back ; tests HTTP de chaque cas ; `security-auditor` (branche seulement), 0 point important.

**T15. `feat: limit login attempts`** — agent:marius · J2, 2 jan · T14 · S
Fait quand : `@nestjs/throttler` sur `POST /auth/login` seulement (valeur dans l'ADR), puis 429 ; nginx transmet l'IP réelle ; test.

**T16. `feat: protect network write routes by role`** (ferme #7) — agent:marius · J2, 5 jan · T14 · M
Fait quand : écritures sur `/network` exigent une session ; droits selon R6 (national tout, régional ses régions, référent ses réseaux en modification seulement) ; 401 sans session, 403 hors périmètre ; un garde global refuse toute route d'écriture non marquée.
Vérifier : table de tests rôle × action × région ; `security-auditor`.

**T17. `feat: add the user management API scoped by role`** (ferme #8) — agent:marius · J2, 7 jan · T14 · M
Fait quand : lister (paginé, par périmètre), créer (mot de passe temporaire renvoyé une fois), modifier, désactiver, **supprimer définitivement** (admin national seulement, avec anonymisation du journal), remettre un mot de passe temporaire, choisir les régions d'un admin régional, choisir les réseaux d'un référent (adhésion « référent ») ; on ne peut pas se désactiver soi-même ni retirer le dernier admin national.
Vérifier : tests HTTP par rôle ; `security-auditor`.

**T18. `feat: add the login and logout pages`** — agent:wassim · J2, 31 déc · T10 (contrat) · M
Fait quand : nouvelle route et page `/connexion` accessible (l'ancienne `/login` a été supprimée par l'audit F5), déconnexion dans l'en-tête, store Pinia `auth`, page « changer mon mot de passe » forcée si mot de passe temporaire ; marche contre une API simulée, puis contre la vraie API (lancement local sans Docker de T32, ou e2e T33a).
Vérifier : CC front ; tests vitest ; capture Playwright ; `accessibility-tester` (critères RGAA).

**T19. `feat: guard pages and show the menu by role`** — agent:wassim · J2, 3 jan · T18 · S
Fait quand : pages d'admin = session obligatoire (retour à la page demandée après connexion) ; menu selon le rôle ; page 403 simple.

**T20. `feat: add the user list and the user creation form`** — agent:wassim · J2, 8 jan · T17 (contrat), T19 · M
Fait quand : liste paginée du périmètre ; création (rôle global, régions, réseaux du référent) ; mot de passe temporaire affiché une fois avec « copier » ; erreurs en français.

**T21. `feat: add user edit, deactivation, deletion and password reset screens`** — agent:wassim · J2, 10 jan · T20 · M
Fait quand : modifier, désactiver, supprimer définitivement (national seulement, double confirmation qui explique la conséquence), remettre un mot de passe temporaire.

### Étape 1 : MVP — réseaux consolidés, carte, aide (J2)

**T22. `feat: link networks to a commune and add visibility and activity`** — agent:marius · J2, 8 jan · T11, T16 · M
Fait quand : création et modification avec commune (région déduite), position (par défaut le centre de la commune), description courte, `visible`, `active` ; recherche de commune `GET /commune?q=` ; liste publique = réseaux visibles et actifs seulement ; filtre par région ; un admin voit aussi les réseaux cachés de son périmètre.
Vérifier : CC back ; tests par rôle.

**T23. `feat: show and manage networks by role, region and commune`** — agent:wassim · J2, 13 jan · T22, T19 · M
Fait quand : la liste affiche commune, département, région, filtre par région ; formulaire avec recherche de commune accessible, description courte, interrupteurs visible / actif ; boutons selon le rôle ; 403 propre.

**T24. `fix: ask for confirmation before deleting a network`** — agent:wassim · J2, 23 déc · aucune · S
Fait quand : dialogue accessible (focus piégé, `Échap` annule, retour du focus).

**T25. `fix: return the total number of networks with each page`** — agent:marius · J2, 23 déc · aucune · S
Fait quand : `GET /network/page/:page` renvoie `{ items, total, pageSize }`.

**T26. `fix: disable next page on the last page and after a delete`** — agent:wassim · J2, 24 déc · T25 · S

**T27. `fix: show API error messages in French`** — agent:wassim · J2, 24 déc · aucune · S
Fait quand : table des erreurs connues (400 par champ, 401, 403, 404, 409, 413, 429, erreur réseau) ; aucun message anglais visible.

**T28. `feat: add the network map data endpoint`** — agent:marius · J2, 10 jan · T22 · S
Fait quand : `GET /network/map` renvoie les réseaux visibles et actifs avec position (id, nom, commune, latitude, longitude), sans donnée personnelle ; réponse légère (pas d'image).

**T29. `feat: add the network map with Leaflet and OpenStreetMap`** — agent:wassim · J2, 15 jan · T28 · M
Fait quand : nouvelle route et page `/carte` (`/map-network` a été supprimée par l'audit F4) avec Leaflet et tuiles OpenStreetMap, chargés **seulement** sur cette page ; liste accessible des mêmes réseaux à côté (la carte n'est pas le seul moyen) ; CSP nginx ouverte pour le domaine des tuiles (fichier du domaine M : l'agent M le vérifie dans sa revue) ; page vie privée complétée (les tuiles sont servies par OpenStreetMap) ; attribution OSM affichée ; poids de la page noté pour le RGESN.
Vérifier : CC front ; capture ; `accessibility-tester`.

**T30. `feat: add a help button and a help page`** — agent:wassim · J2, 3 jan · aucune · S
Fait quand : bouton « Aide » visible sur chaque page (en-tête) ; page `/aide` en français très simple, par rôle, avec une section par fonction ; visite guidée **facultative** (lien « Découvrir l'application » sur la page d'aide et après la première connexion, jamais de fenêtre imposée) ; texte grand, contrastes RGAA.

**T31. `fix: finish the design system follow-ups`** — agent:wassim · J2, 28 déc · aucune · S
Fait quand : bouton de menu lisible au survol et en page active (texte + indicateur non coloré) ; `h1` de l'accueil lisible ; logos branchés ou retirés ; `docs/design-system.md` à jour.

### Étape 1 : MVP — CI de bout en bout, note de décision, recette

**T32. `tech: run the full stack in CI for end-to-end tests`** — agent:marius · J2, 31 déc · T13 · M
Fait quand : job `e2e` dans `ci.yml` : Docker Compose, migrations, import des communes (extrait), seed, puis Playwright ; captures et traces en artefact si échec ; dans `ci-ok` ; moins de 15 min. Plus un lancement local **sans Docker** pour les agents (`npm run e2e:local` : PostgreSQL 16 local, faux stockage d'images à la place de MinIO activé par une variable, jamais en recette ; back et front lancés), décrit dans `docs/claude-code.md`.

**T33a. `test: add Playwright end-to-end tests for login`** — agent:wassim · J2, 8 jan · T32, T18 · S
Fait quand : ADR 0006 (Playwright) ; scénarios connexion, déconnexion, mot de passe temporaire ; axe-core sur chaque page ; la plupart des cas tournent aussi contre une API simulée (`page.route`) pour un retour rapide ; la CI lance la pile complète.
Vérifier : job `e2e` vert ; 0 violation axe « serious » ou « critical ».

**T33b. `test: add end-to-end tests for accounts and networks`** — agent:wassim · J2, 14 jan · T33a, T20, T23 · S
Fait quand : création de compte, CRUD réseau par un admin régional, refus d'un référent ; axe-core sur chaque page.

**T33c. `test: add end-to-end tests for the network map`** — agent:wassim · J2, 16 jan · T33a, T29 · S
Fait quand : carte et liste accessible des réseaux ; axe-core sur la page.

**T34. `docs: write the decision note on the technical stack`** — agent:marius · J1, 8 jan · T10 · M
Fait quand : `docs/decision/note-de-decision-pile.md` (2 à 4 pages) : besoin, critères, options comparées, choix = pile actuelle, coûts, risques, liens ADR ; brouillon d'e-mail à Sabine (issue, label `humain`).

**T35. Envoyer la note de décision** — humain (Marius) · J1, 15 jan · T34.

**T36. `chore: prepare nginx and the front image for the recette`** — agent:marius · J2, 12 jan · aucune · S
Fait quand : `Cache-Control: no-cache` sur `index.html`, cache long sur `/assets/` ; nginx non root ; en-têtes de sécurité gardés.

**T37. `chore: use a dedicated MinIO user and add a health endpoint`** — agent:marius · J2, 12 jan · aucune · S

**T38. `docs: write the installation and deployment guide`** — agent:marius · J4, 15 jan · T12, T13, T36, T37 · M
Fait quand : `docs/installation.md` : prérequis, DNS et HTTPS (nom de domaine), `.env`, premier lancement, import des communes, premier admin, seed (recette seulement), mise à jour, sauvegarde, dépannage.

**T39. `feat: add backup and restore scripts`** — agent:marius · J4, 15 jan · aucune · S

**T40. `docs: decide the object storage for the recette`** (ferme #83) — agent:marius · J2, 15 jan · T41 · S
Fait quand : ADR 0007 garde MinIO, sauf si l'hébergeur offre un stockage S3.

**T41. Obtenir l'hébergement de recette** — humain (Marius) · J2, 8 jan
OVH si ouvert ; sinon demander un serveur à l'administrateur réseau de Polytech et pointer le nom de domaine de Marius ; sinon démo sur le poste de Marius + guide d'installation.

**T42. `chore: add the deploy script and the recette checklist`** — agent:marius · J2, 18 jan · T38 · S

**T43. Déployer en recette** — humain (Marius, 45 min) · J2, 29 jan · T41, T42.

### Étape 1 : MVP — parcours national (J3)

**T44. Faire choisir le parcours national par Sabine** — humain (Marius) · J3, 11 jan (limite 18 jan) · T08. Sans réponse le 18 jan : option A.

**T45. `docs: specify the chosen national journey`** — agent:wassim · J3, 20 jan · T44 · S

**T46. `feat: add the national journey API (read)`** — agent:marius · J3, 24 jan · T45, T16 · M
(Option A : liste des régions avec nombre de réseaux, de référents et d'admins régionaux ; détail d'une région.)

**T47. `feat: add the national journey API (write)`** — agent:marius · J3, 27 jan · T46 · M
(Option A : ouvrir ou fermer une région, nommer ou retirer un admin régional ; journalisé.)

**T48. `feat: add the national journey screens (read)`** — agent:wassim · J3, 27 jan · T46 (contrat) · M

**T49. `feat: add the national journey screens (write)`** — agent:wassim · J3, 31 jan · T47, T48 · M

**T50. `test: add end-to-end tests for the national journey`** — agent:wassim · J3, 2 fév · T49, T33a · S

### Étape 1 : MVP — qualité, documentation, porte

**T51. `docs: audit RGAA on the key pages`** — agent:wassim · J4, 29 jan (premier passage dès T23) · T23 · M
Fait quand : `docs/qualite/audit-rgaa.md` : accueil, connexion, réseaux, carte, comptes, aide, parcours national, vie privée ; axe + ce qu'un agent peut vérifier de la grille RGAA 4.1 ; liste des critères qui demandent un humain (pour T51b) ; une issue par non-conformité bloquante.

**T51b. Faire l'audit RGAA à la main** — humain (Wassim, environ 2 h) · J4, 31 jan · T51
Lecteur d'écran (NVDA ou VoiceOver), vraie navigation au clavier, Wave, sur les pages de T51. Wassim écrit ses résultats en commentaire de l'issue ; l'agent W les reporte dans `docs/qualite/audit-rgaa.md`. Le rapport dit que cette partie est faite par un humain.

**T52. `fix: correct the blocking RGAA non-conformities`** — agent:wassim · J4, 2 fév · T51, T51b · M

**T53. `docs: measure eco-design with NumÉcoDiag and the RGESN`** — agent:wassim · J4, 2 fév · T29 · M
Fait quand : grille NumÉcoDiag remplie (comparée aux 37 % de l'app actuelle), déclaration RGESN 2024, mesures de pages par Playwright en CI (changement de `.github/workflows/` : un humain pose `humain:ok` à la main).

**T54. `docs: write the technical documentation`** — agent:marius · J4, 30 jan · T17, T22 · M
Fait quand : `docs/technique/` : architecture, modèle de données, API (routes, droits, erreurs), sécurité, tests, CI, ADR, comment reprendre le projet.

**T55. `docs: start the AI usage log for the report`** — agent:marius · J5, 23 déc puis chaque lundi · aucune · S

**T56. `chore: check that the MVP is ready and open the release`** — agent:marius · J4, 3 fév · toutes les tâches d'agents de l'étape 1 · S
Fait quand : chaque engagement de la lettre est relié à une PR fusionnée et à un test ; CI, e2e, audits RGAA et RGESN verts ; une issue `humain` « Tester le MVP » avec la liste des tests à faire à la main (par rôle, 30 à 45 min) ; PR `chore: release v1.0.0` de `development` vers `main` ouverte (skill `release`), notes de version ; drapeau de parité éteint vérifié. **Pas de fusion par un agent.** Wassim approuve la PR de release (ruleset `main-release` : Marius ne peut pas, il a fait le dernier push).

**T57. Tester le MVP, le livrer et demander la validation** — humain (Marius, Wassim) · J4, 12 fév · T56
Fait quand : Wassim approuve la PR de release, Marius la fusionne (merge commit), pose le tag depuis son poste (`git fetch origin && git tag v1.0.0 origin/main && git push origin v1.0.0`), déploie la recette ; Marius et Wassim font **un** test avec la liste ; chaque bug = une issue avec les labels `bug` et `priorité` ; e-mail à Sabine pour la validation écrite (brouillon par l'agent M). Correctifs : `development` puis `v1.0.1`.

### Étape 2 : parité avec l'app actuelle (jalon « Étape 2 : parité »)

Source : `docs/heritage/inventaire-existant.md` (numéros V, C, P, G, A, T). Les 9 anomalies de la production (section 5 de l'inventaire) ne sont **pas** reproduites. G18 (sans route en production) n'est pas reprise. Chaque tâche ajoute son aide et ses tests e2e. Toutes ces tâches ont le label `étape:parité` et sont « Bloquée par » T56 sauf règle D.2 (règle 3).

**Avant la release v1.0.0** (PR de release de T57 fusionnée) : l'agent prend d'abord les tâches sans effet visible (P00, P01, modèles et migrations sans route publique). Une PR de parité qui ajoute une route ou un écran passe derrière le drapeau `FEATURE_PARITE` (back) / `VITE_FEATURE_PARITE` (front), éteint par défaut. Le drapeau reste éteint en recette jusqu'à P32.

**P00. `tech: add the parity feature flag`** — agent:marius · S
Fait quand : `FEATURE_PARITE` dans `env.ts`, `.env.example` et les deux compose (défaut `false`) ; `VITE_FEATURE_PARITE` lu au build ; les routes back marquées « parité » renvoient 404 quand le drapeau est éteint ; le routeur front masque les pages et liens de parité ; tests drapeau éteint et allumé.

**P01. `docs: add ADR 0008 on orders, products and purchases`** — agent:marius · M
Fait quand : modèle compatible avec l'app actuelle : sous-groupes, commande (5 états A à E, date de gel, date de distribution), produit (prix, unité, carton, quota, quantum, poids, image, ordre), achat (un par produit et par membre), message, journal, classement ; règles de droits (producteur limité à **ses** commandes : anomalie 3 corrigée ; changements d'état en POST, jamais en GET) ; **texte riche** (description longue d'un réseau G4 et V3, présentation producteur P6) : choix de l'éditeur et nettoyage HTML côté back (risque XSS) ; contrat d'API.

**P02. `feat: add network subgroups and the regulator role`** — agent:marius · M · `schema` — A10, rôle régulateur.
**P03. `feat: manage subgroups and regulators`** — agent:wassim · S — écrans.

**P04. `feat: add public sign-up and network candidacies`** — agent:marius · M — V4, C2, C3, C4, G2, G3 (visible, validation automatique). Sans e-mail (P26).
**P05. `feat: add sign-up, candidacy and join screens`** — agent:wassim · M — inscription, rejoindre, annuler, quitter, candidatures en attente (G2), réglages du réseau (G3), statut sur la page réseau (V3).

**P06. `feat: add my account endpoints`** — agent:marius · S — C11, C12, C13 (refusé pour un admin).
**P07. `feat: add my account screens`** — agent:wassim · S — C10 (rang : après P21), C11, C12, C13.

**P08. `feat: add the member management API`** — agent:marius · M — G13, A4 (adhésions historisées, rôles cumulables, sous-groupe).
**P09. `feat: add the member management screen`** — agent:wassim · M.

**P10. `feat: add orders and their life cycle`** — agent:marius · M · `schema` — G5, G7, G8, P2, P4.
**P11. `feat: add products with unit normalisation and images`** — agent:marius · M — G6, P3, T4, T7 (image carrée, réduite).
**P12. `feat: copy an order from an earlier one`** — agent:marius · S — G5, G6 (importer des produits d'anciennes commandes), P2 (copie sans quotas).
**P13. `feat: add the admin dashboard`** — agent:wassim · M — G1, P1 (menu de saut entre réseaux).
**P14. `feat: add order and product editing screens`** — agent:wassim · M — G6, G7, G8, P3, P4, prévisualisation.

**P15. `feat: add purchases with quotas`** — agent:marius · M · `schema` — C6, C7 (premier arrivé, premier servi), C8, G9.
**P16. `feat: add the buyer order screens`** — agent:wassim · M — C5 (compte à rebours, messages), C6, C8.
**P17. `feat: add the members purchases grid`** — agent:wassim · M — G9 (le régulateur voit son sous-groupe).

**P18. `feat: add order summaries and exports`** — agent:marius · M — G11, G12, P5 : en ligne, Excel, PDF tableau, PDF cartes, par sous-groupe.
**P19. `feat: add order summary screens and downloads`** — agent:wassim · S.

**P20. `feat: add archives and empty order cleanup`** — agent:marius + agent:wassim (2 PR S) — G10, P8.
**P21. `feat: add purchase history and buyer ranking`** — agent:marius + agent:wassim (2 PR S) — C9, A8, T2 (calcul de nuit).
**P22. `feat: add network and global messages`** — agent:marius + agent:wassim (2 PR S) — G15, P7, A5.
**P23. `feat: add network directories`** — agent:marius + agent:wassim (2 PR S) — C14, G14.
**P24. `feat: add the action log`** — agent:marius + agent:wassim (2 PR S) — T3, A7 (1024 dernières actions). Le modèle `JournalEntry` existe depuis T11 : cette tâche ajoute ce qui manque et les écrans.
**P25. `feat: freeze orders automatically each night`** — agent:marius · S — T1 (anomalie 1 corrigée : une tâche par traitement).
**P26. `feat: send e-mails (password reset, candidacy, order summary)`** — agent:marius + agent:wassim · M — V6, C15, G16, T8. Pas de contact avec l'expert technique (décision de Marius, 15 déc) : envoi réglé par variables d'environnement.
**P27. `feat: add the logged-in home page`** — agent:wassim · S — C1.
**P28. `feat: add producer profiles and producers on the map`** — agent:marius + agent:wassim (2 PR S) — P6, G17, V2 (producteurs géolocalisés), T6 (Plus Codes).
**P29. `feat: add editable home text and content pages`** — agent:marius + agent:wassim (2 PR M) — V1 (texte d'accueil), V7 (pages libres, mentions légales qui marchent : anomalie 9), A9, recherche dans les pages.
**P30. `feat: add network search`** — agent:marius + agent:wassim (2 PR S) — T5.
**P31. `feat: let a national admin act as another user for support`** — agent:marius + agent:wassim (2 PR S) — A6, journalisé, bandeau visible, réservé à l'admin national.
**P32. `chore: check parity and open the release`** — agent:marius · S
Fait quand : tableau `docs/plan/parite.md` (66 fonctions → PR et test) ; drapeau `FEATURE_PARITE` retiré (parité allumée) ; issue `humain` « Tester la parité » ; PR `chore: release v2.0.0` (Wassim l'approuve).
**P33. Tester la parité et la livrer** — humain (Marius, Wassim) · comme T57.

**H-P. ~~Obtenir le contact de l'expert technique et l'accès SMTP~~** — annulée le 16 déc : Marius ne demande rien à l'expert (issue #196 fermée).

### Étape 3 : optionnels (jalon « Étape 3 : optionnels »)

**O01. `docs: propose the optional features to start`** — agent:marius · S · après P32
Fait quand : bilan + 3 propositions (le tableau de bord de suivi cité par la lettre, et d'autres nouveautés, par exemple tirées de la section 4 de l'inventaire), avec effort et risques (issue `humain`).
**O02. Accord écrit de Sabine** — humain (Marius). Les issues des optionnels sont créées seulement après cet accord.

### Rapport et soutenance (J5)

Ces tâches ont une ligne « Pas avant : <date> » : elles ne sont pas prêtes avant cette date, même si leurs dépendances sont fermées.

**R01. `docs: draft the report, part 1 (context, method, project management)`** — agent:marius · J5, 16 fév · Pas avant : 9 fév · T55 · M
**R02. `docs: draft the report, part 2 (accessibility, eco-design, tests)`** — agent:wassim · J5, 16 fév · Pas avant : 9 fév · T51, T53 · M
**R03. `docs: draft the report, part 3 (architecture, security, results)`** — agent:marius · J5, 17 fév · Pas avant : 9 fév · T54 · M
**R04. `docs: draft the poster and the demo script`** — agent:wassim · J5, 18 fév · Pas avant : 12 fév · T56 · S
Fait quand (R01 à R04) : `docs/pfe/` en Markdown (ou au modèle Polytech s'il est déposé), chaque chiffre avec sa source, usage de l'IA décrit honnêtement ; démo de 5 min avec plan B hors ligne.
**R05. Rendre rapport, poster, fiche** — humain · 22 fév.
**R06. Message du lundi à Sabine** — humain (Marius, 1 clic) · chaque lundi · brouillon Gmail de la routine du lundi.
**R07. Point avec la tutrice** — humain · toutes les 2 semaines · même résumé.

---

## D. Protocole de travail des deux agents

Voir [`protocole-agents.md`](protocole-agents.md), section D.

## E. Autonomie et reprise après la limite d'usage

Voir [`protocole-agents.md`](protocole-agents.md), section E (routines, plafond d'usage, prompts à coller).

---

## F. Actions humaines

| Quand | Qui | Action | Durée | Lien |
|---|---|---|---|---|
| 15 déc | Marius | Approuver ce plan (fait) | — | ce document |
| 16 déc | Wassim | Faire relire la PR du plan par son Claude (prompt de la section I), lire la revue, puis approuver la PR | 30 min | onglet Pull requests |
| 16-17 déc | Wassim | Les 5 points de l'e-mail du 15 déc (projet claude.ai, GitHub, environnement, plugins, test) | 30 min | e-mail du 15 déc |
| 17 déc | Wassim | Choisir la règle d'usage de ses routines (pas de plafond, arrêt à 70 %, ou toutes les 3 h) ; valider le pied de revue `_Revue de l'agent W_` | 5 min | E.1 bis, D.5 |
| 17 déc | Marius, Wassim | Accepter (ou non) le risque restant de H : une session Claude **locale** qui poserait `humain:ok` n'est pas reconnue | 2 min | section H |
| 17 déc | Marius | Ruleset `development` : décocher « Require branches to be up to date » | 2 min | https://github.com/mxrjup/solalim/rules/29185456 |
| 17 déc | les deux | Signer la lettre, l'envoyer à la tutrice | 15 min | `solalim/lettre-de-mission/` |
| 17-18 déc | Marius, Wassim | Créer les routines (E.1) dans son projet, en pause ; test T06 ; puis activer. Accorder Gmail à la routine du lundi seulement | 20 min chacun | page des routines du projet |
| 18 déc | Marius | Envoyer à Sabine les 3 options du parcours national | 10 min | issue T08 |
| 18 déc | Marius | Supprimer les 4 branches Dependabot orphelines (facultatif) | 1 min | https://github.com/mxrjup/solalim/branches |
| Sur demande | Marius ou Wassim | Lire le diff, puis poser à la main `humain:ok` sur une PR qui change `.github/`, `.claude/` ou `scripts/` (T07, T07b, T32, T53, Dependabot des actions) | 5 min | lien dans la PR |
| Chaque matin | les deux | Regarder les issues `humain` (s'il y en a) | 10 min | https://github.com/mxrjup/solalim/issues?q=is%3Aopen+label%3Ahumain |
| Chaque lundi | Marius | Relire et envoyer le brouillon Gmail | 2 min | Gmail, brouillons |
| 4 jan | Marius | Relancer Bastien et Sabine : accès Teams, OVH (rien pour l'expert technique) | 10 min | — |
| 8 jan | Marius | Hébergement de recette : OVH, sinon admin réseau de Polytech + nom de domaine | 30 min | issue T41 |
| 11 jan (limite 18) | Marius | Faire choisir le parcours national | 10 min | issue T44 |
| 15 jan | Marius | Envoyer la note de décision | 10 min | issue T35 |
| Semaine du 18 jan | Marius | Faire relire le jeu d'essai par Sabine | 5 min | issue T13 |
| 22-29 jan | Marius | Déployer la recette, envoyer l'URL et les comptes de test | 45 min | `docs/installation.md` |
| 31 jan | Wassim | Audit RGAA à la main : lecteur d'écran, clavier, Wave | 2 h | issue T51b |
| Quand le MVP est « prêt » (au plus tard 3 fév) | Marius, Wassim | Wassim approuve la PR de release, Marius la fusionne, pose le tag v1.0.0 et déploie ; **un** test du MVP avec la liste ; bugs en issues `bug` + `priorité` | 1 h 30 | issue T57 |
| 12 fév | Marius | Demander la validation écrite de Sabine | 10 min | issue T57 |
| Toutes les 2 semaines | les deux | Point avec la tutrice | 30 min | brouillon du lundi |
| 15-21 fév | les deux | Finir rapport, poster, fiche | plusieurs heures | `docs/pfe/` |
| 22 fév | les deux | Rendus | 15 min | Moodle [à vérifier] |
| 24-26 fév | les deux | Soutenance | — | `docs/pfe/demo.md` |
| Quand la parité est « prête » | Marius, Wassim | Release v2.0.0 (Wassim approuve, Marius fusionne et pose le tag) ; **un** test de la parité | 2 h | issue P33 |
| Après la parité | Marius | Accord écrit de Sabine pour les optionnels | 10 min | issue O02 |
| Si repli D.8 point 2 | Marius | Ajouter la règle `autoMode.allow` au script cloud (jamais un agent) | 15 min | D.8 |
| Si repli D.8 point 3 | Wassim / Marius | Approuver les PR `humain:approve` | 5 min par jour | lien dans le commentaire |

Charge de Wassim (estimation) : environ 10 min par jour (issues `humain`, `humain:ok`), plus 5 min par jour si repli D.8, plus environ 6 h au total pour les tests du MVP et de la parité et l'audit RGAA, hors rapport.

---

## G. Définition de « fini » d'une tâche

1. Tests écrits avant ou avec le code. Une logique nouvelle a son test.
2. CC front et back vertes, `ci-ok` vert.
3. Aucune règle affaiblie (test sauté, `eslint-disable`, `@ts-ignore`, seuil baissé, hook contourné).
4. Toute entrée de l'API passe par un DTO `class-validator`. Toute route d'écriture est protégée et testée (401, 403).
5. Une page touchée reste conforme au RGAA (`accessibility-tester`, 0 violation axe grave en e2e).
6. La page d'aide est à jour si une fonction visible change.
7. Aucune fonction de l'inventaire ne régresse.
8. Doc à jour (README, `docs/`, ADR) ; une variable ajoutée va dans `env.ts`, `.env.example` et les deux compose.
9. Aucun secret ni adresse e-mail personnelle dans le dépôt.
10. PR petite, un sujet, titre Conventional Commits sans scope, `Closes #N`.
11. Revue croisée approuvée, fils résolus, issue fermée par la fusion.

---

## H. Risques

| Risque | Signe d'alerte | Réponse |
|---|---|---|
| L'outil refuse l'approbation ou l'auto-merge | Test T06 en échec | Repli D.8. |
| Usage de Marius au-dessus de 75 % | `usage.json` à 70 % souvent ; page claude.ai/settings/usage | Arrêt automatique à 70 % (E.1 bis) ; sinon routines plus espacées. |
| Quota Pro trop court avec tout sur Opus | Journaux sans `FIN`, peu de PR par jour | Routines toutes les 3 h ; puis Sonnet pour les tâches simples (décision de Marius). |
| La routine de revue ne se lance pas depuis le projet | Confirmé le 16 déc (test T06) | Les routines de 2 h font la revue (étape 5) ; routine horaire facultative. |
| Hébergement de recette en retard | Rien le 8 jan | Serveur de Polytech + nom de domaine ; sinon démo sur le poste de Marius. |
| Sabine ne choisit pas le parcours | Rien le 18 jan | Option A. |
| Parité trop longue pour le 22 février | Moins de la moitié des tâches P fermées le 8 fév | Le MVP reste la livraison de la lettre ; la parité continue après la soutenance si Sabine le veut ; le rapport présente l'état réel. |
| Pas de serveur d'envoi d'e-mails choisi | Pas de contact avec l'expert (décision du 15 déc) | P26 n'est plus bloquée : envoi réglé par variables d'environnement (`env.ts`, `.env.example`, compose). Marius et Wassim choisissent le serveur réel avant la mise en recette. |
| Pas de coordonnées pour les communes | `geo.api.gouv.fr` inaccessible depuis le serveur | Le référent place le réseau sur la carte. |
| Mélange MVP et parité | PR de parité visible fusionnée avant v1.0.0 | D.2 règle 3 : avant v1.0.0, parité sans effet visible d'abord, sinon derrière le drapeau `FEATURE_PARITE` éteint (P00) ; le réviseur refuse une PR visible sans drapeau ; T56 vérifie le drapeau. |
| Un agent pose lui-même `humain:ok` (même compte GitHub que son humain) | Timeline : `labeled` par l'app `claude` | Le job `garde-fous` refuse ce label s'il vient d'une session Claude (D.5 bis). Reste un risque : une session Claude **locale** avec le jeton personnel n'est pas marquée. Règle écrite dans CLAUDE.md et les prompts. À accepter par Marius **et** Wassim (F, 17 déc). |
| Quota de Wassim épuisé : plus personne n'approuve les PR de l'agent M | PR de M en `status:review` depuis plus de 12 h | Label `humain:approve` ; Wassim approuve en un clic (D.8 point 3). |
| Conflits de fichiers entre agents | PR en conflit | D.2 règle 4, une PR `schema`, PR petites. |
| Revue en boucle | 3 `REQUEST_CHANGES` | Escalade au 4e. |
| Boucle qui consomme l'usage | Exécutions sans PR fusionnée, mêmes erreurs répétées | Plafonds de D.7 bis, chien de garde 24 h, arrêt à 70 % d'usage. |
| Revue de complaisance | Taux d'approbation au premier passage > 80 % ; bug trouvé par l'audit ou le test humain | D.5 bis : job `garde-fous`, preuves dans la revue, audit du dimanche, test humain. |
| CI rouge sur `development` | Job rouge après fusion | Priorité 1. |
| Faille dans l'auth | Point important du `security-auditor` | Pas d'approbation ; correction avant fusion. |
| Adresse e-mail dans le dépôt | Revue | Refus (G.9). Les adresses restent dans la routine du lundi. |

---

## I. Lancement, dans cet ordre

1. **PR du plan** (cette session, 15 déc) : `docs: add the project plan and the agent protocol` vers `development` : `docs/plan/README.md`, `docs/plan/protocole-agents.md` (sections D et E, sans adresse e-mail), `docs/heritage/` (documents de R20).
2. **Revue du plan par le Claude de Wassim** (16 déc) : Wassim colle le prompt de revue dans un fil de son projet. Son Claude relit tout le plan et poste une revue GitHub sous `wassim-png`. Cette session corrige le plan. Puis Wassim approuve, et la PR fusionne (auto-merge squash). Fait le 15 déc : 2 bloquants et 21 remarques, tous intégrés en version 2.1.
3. **Création de la file** (cette session, après la fusion) : labels, 7 jalons, issues (T07 à T57, P00 à P33, O01, O02, R01 à R07, dans l'ordre, avec « Bloquée par » et « Pas avant »), issues de journal et de suivi. Repli : `scripts/plan-to-github.sh`.
4. **T02 et T03** (cette session).
5. **Vérifier les configurations** (16-17 déc) : Marius décoche « branche à jour obligatoire » ; Wassim fait les 5 points de l'e-mail du 15 déc ; chacun crée ses routines (E.1) **en pause** dans son projet.
6. **Test à blanc** (16-17 déc, T06) : « Lancer maintenant » sur les routines ; T07 et T07b servent de PR de test ; les 16 contrôles de D.10 doivent être verts. Chaque échec : repli de D.10, correction, nouveau test.
7. **Lancement** : activer les routines. Premier passage réel : agent M sur T09 (NestJS 12), agent W sur T08 (options du parcours).

### Prompt de revue du plan pour le Claude de Wassim (à coller dans un fil de son projet)

```text
Relis la pull request « docs: add the project plan and the agent protocol » du dépôt mxrjup/solalim (vers development). Elle contient le plan du PFE Solalim (docs/plan/README.md), le protocole des deux agents (docs/plan/protocole-agents.md) et des documents de l'an dernier (docs/heritage/). Lis aussi CLAUDE.md, README.md, docs/claude-code.md, docs/audit-2026-12.md, .claude/ et .github/.

Tu es le futur agent W (Claude de Wassim, GitHub wassim-png) : front, écrans, aide, RGAA, RGESN, tests de bout en bout. Vérifie, en français simple :
1. Faisabilité : chaque tâche de l'agent W est-elle faisable dans une session cloud (pas de Docker, proxy GitHub, gh api REST seulement) ? Ses dépendances sont-elles justes ?
2. Cohérence : contrats d'API entre back et front, ordre des tâches, dates des jalons, lien avec la lettre de mission et l'inventaire (docs/heritage/inventaire-existant.md). Une fonction de l'inventaire est-elle oubliée ?
3. Protocole : prompts des routines, revue croisée, garde-fous (D.5 bis), plafonds (D.7 bis), test à blanc (D.10). Y a-t-il un blocage, une boucle ou un risque de sécurité non traité ?
4. Charge et risques pour Wassim.
Poste une revue GitHub (gh api REST, POST .../pulls/N/reviews) : REQUEST_CHANGES si un point bloque, sinon COMMENT avec tes remarques. N'approuve pas : Wassim approuve lui-même après lecture. Corps : « Bloquant / À améliorer / Vérifié », avec la section et le numéro de tâche. Pied : « _Revue du plan par le Claude de Wassim (Claude Code)_ ». Ne pousse rien sur la branche.
```

## J. Faits non vérifiés et décisions prises à ta place

### J.1 Faits non vérifiés

| Fait | Où |
|---|---|
| Une routine créée depuis un projet claude.ai accepte un déclencheur GitHub (PR) | E.1, T06 |
| Une routine de projet peut utiliser le connecteur Gmail pour créer un brouillon | E.6 |
| L'approbation par un agent sous un compte humain et l'auto-merge passent l'auto mode si le prompt les autorise | D.8, T06 |
| Pro inclut Opus 5.5 dans Claude Code et le quota tient avec 5 routines sur Opus | E.1, H |
| Le sous-agent lancé avec `model: sonnet` reste sur Sonnet même si la routine est sur Opus | T07, E.3 |
| `geo.api.gouv.fr` est accessible depuis le serveur de recette | T12 |
| Recommandation CNIL actuelle : 12 caractères minimum | T10 |
| Format du rapport et du poster, lieu de dépôt (Moodle ?) | R01 à R05 |
| Estimations : 2 à 3 PR par agent et par jour ; MVP prêt fin janvier ; parité vers le 15-25 février | A, B |
| Le job e2e tient en moins de 15 min (MinIO construit depuis les sources) | T32 |
| Nom actuel des routines dans la doc (« scheduled tasks » selon la revue de Wassim) | E.1 |

### J.2 Décisions prises à ta place

| Décision | Où |
|---|---|
| Règle « jamais de pause » : si l'étape en cours n'a plus de tâche prête, l'agent prend l'étape suivante, même avant que l'étape soit « prête » | D.2, règle 3 |
| Les tâches du rapport ne sont pas prises avant le 9 février | R01 à R04 |
| Découpage de la parité en 33 tâches P, avec P01 (ADR des commandes) en premier | C |
| Les 9 anomalies de la production sont corrigées, pas reproduites ; G18 non reprise | C, étape 2 |
| Position GPS d'un réseau = centre de la commune par défaut, modifiable | T12, T22 |
| La visite guidée est un lien facultatif, pas une fenêtre | T30 |
| Suppression RGPD réservée à l'admin national, avec anonymisation du journal | T17, T21 |
| Routines de revue sans verrou | E.2 |
| Brouillon pour la tutrice sans destinataire (adresse inconnue) | E.6 |
| Bugs humains = labels `bug` + `priorité`, avant toute autre tâche | D.2 |
| Release v1.0.0 pour le MVP, v2.0.0 pour la parité | T57, P33 |
| Si le quota ne tient pas : d'abord routines toutes les 3 h, puis Sonnet pour les tâches simples, sur ta décision | E.1, H |
| Avant v1.0.0 : parité sans effet visible d'abord, puis drapeau éteint (options b puis a de la revue de Wassim) | D.2, P00 |
| Plafond de 5 pushes de CI pour les tâches e2e | D.7 bis |
