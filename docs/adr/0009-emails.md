# ADR 0009 : envoi des e-mails

Date : 2026-12-22. Statut : **proposé** par l'agent M (tâche P26, #183). À relire par l'agent W. Fonctions de l'inventaire : V6 (mot de passe oublié), C15 (recevoir les e-mails), G16 (récapitulatif aux acheteurs), T8 (SMTP).

## Contexte

L'app actuelle envoie des e-mails par SMTP avec le préfixe « [Circuits Courts Civam] ». Le serveur d'envoi du nouveau site n'est pas choisi (décision du 15 déc : pas de contact avec l'expert technique ; Marius et Wassim choisissent avant la recette).

## Décisions

1. **Un service, `MailService`** (`back/src/mail/`), global. `send({ to, subject, text })` rend `true` si le serveur accepte l'e-mail, `false` sinon. **Il ne lève jamais d'erreur** : un e-mail raté n'annule pas l'action qui l'a demandé (la réponse à une candidature reste enregistrée). L'échec est écrit dans le journal du serveur, **sans l'objet ni le texte** (ils peuvent porter des noms ou des montants).
2. **Réglage par variables d'environnement** : `SMTP_HOST`, `SMTP_PORT` (587 par défaut), `SMTP_SECURE` (`true` = TLS d'emblée, port 465), `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` (obligatoire si `SMTP_HOST` est réglé), `MAIL_SUBJECT_PREFIX` (« [Circuits Courts Civam] » par défaut, T8). Elles sont dans `env.ts`, `.env.example` et les deux fichiers compose.
3. **Sans `SMTP_HOST`, rien n'est envoyé** (développement, tests, recette sans serveur de mail). Le back écrit seulement un avertissement.
4. **Texte brut, en français**, un seul format. Les liens sont absolus : `APP_ORIGIN` + chemin (`MailService.link`).
5. **Délais courts** : 10 s pour la connexion et l'accueil, 20 s pour la socket, pour qu'un serveur lent ne bloque pas une requête.
6. **Pas d'attente** : l'appelant n'attend pas l'envoi (`void` + journal d'erreur). Les délais ci-dessus sont par étape SMTP, pas au total.
7. **TLS** : en production avec `SMTP_SECURE=false`, STARTTLS est exigé (`requireTLS`) ; un serveur qui ne l'offre pas est refusé. Hors production, un serveur de test sans TLS marche.
8. **Texte saisi par un utilisateur** (prénom, nom de réseau) : mis sur une seule ligne dans le corps, pour qu'il ne puisse pas imiter un paragraphe ou un lien.
9. **Bibliothèque** : `nodemailer` (la référence pour Node, sans dépendance).

## Fait en P26

- C15, réponse à une candidature (G2) : le candidat reçoit « Candidature acceptée » ou « Candidature refusée ». C2 : le même e-mail « acceptée » part quand le réseau valide tout seul un candidat déjà accepté ailleurs. Le texte ne dit pas le prénom : l'adresse d'un compte n'est pas vérifiée, et un prénom saisi par un inconnu ne doit pas arriver dans un e-mail officiel.

## Reste à faire en P26

Rien côté back une fois V6 (PR de réinitialisation) et G16 fusionnés ; les écrans sont à l'agent W (#184).

- V6 : lien de réinitialisation du mot de passe (table de jetons, `schema`).

- G16, récapitulatif aux acheteurs d'une commande gelée : `GET /delivery/:id/invoice-mail` (texte par défaut et acheteurs, gestionnaire seulement, tout état) et `POST /delivery/:id/invoice-mail` (202, `{ recipients }`). Parité (`@Parity()`). Champs remplis pour chaque acheteur : `{{prenom}}`, `{{nom}}`, `{{commande}}`, `{{achats}}`, `{{total}}` ; tout autre `{{…}}` reste tel quel. Le texte se termine par une ligne « Texte écrit par … et envoyé par Solalim ». Les e-mails partent l'un après l'autre après la réponse.
- G16, refus : 409 `WRONG_STATE` si la commande n'est pas gelée ; 503 `MAIL_DISABLED` sans `SMTP_HOST` (rien n'est écrit au journal) ; 400 `TEXT_TOO_LONG` si le texte d'un acheteur dépasse 20 000 caractères ; 429 `TOO_SOON` s'il y a déjà eu un envoi pour cette commande depuis moins d'une heure. Cette limite vaut aussi pour d'autres destinataires de la même commande. Elle est atomique : le comptage et la ligne de journal `INVOICE_MAIL_QUEUED` (nombre de destinataires seulement) sont écrits dans une transaction sous un verrou `pg_advisory_xact_lock` par commande. L'objet est coupé à 200 caractères.

## Limites connues

- L'adresse e-mail d'un compte n'est pas vérifiée à l'inscription : un gestionnaire de mauvaise foi peut faire envoyer un e-mail officiel (texte limité) à une adresse qui n'est pas la sienne. Risque faible ; la vérification d'adresse ne fait pas partie de la parité. Pour G16, le texte est libre (5000 caractères), écrit par un gestionnaire : limité à un envoi par heure et par commande, signé, journalisé.
- Les erreurs SMTP écrites dans le journal peuvent contenir l'adresse du destinataire (« Recipient address rejected »).
- Un `MAIL_SUBJECT_PREFIX` vide donne le préfixe par défaut.
