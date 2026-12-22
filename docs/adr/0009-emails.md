# ADR 0009 : envoi des e-mails

Date : 2026-12-22. Statut : **proposé** par l'agent M (tâche P26, #183). À relire par l'agent W. Fonctions de l'inventaire : V6 (mot de passe oublié), C15 (recevoir les e-mails), G16 (récapitulatif aux acheteurs), T8 (SMTP).

## Contexte

L'app actuelle envoie des e-mails par SMTP avec le préfixe « [Circuits Courts Civam] ». Le serveur d'envoi du nouveau site n'est pas choisi (décision du 15 déc : pas de contact avec l'expert technique ; Marius et Wassim choisissent avant la recette).

## Décisions

1. **Un service, `MailService`** (`back/src/mail/`), global. `send({ to, subject, text })` rend `true` si le serveur accepte l'e-mail, `false` sinon. **Il ne lève jamais d'erreur** : un e-mail raté n'annule pas l'action qui l'a demandé (la réponse à une candidature reste enregistrée). L'échec est écrit dans le journal du serveur, sans le texte du message.
2. **Réglage par variables d'environnement** : `SMTP_HOST`, `SMTP_PORT` (587 par défaut), `SMTP_SECURE` (`true` = TLS d'emblée, port 465), `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` (obligatoire si `SMTP_HOST` est réglé), `MAIL_SUBJECT_PREFIX` (« [Circuits Courts Civam] » par défaut, T8). Elles sont dans `env.ts`, `.env.example` et les deux fichiers compose.
3. **Sans `SMTP_HOST`, rien n'est envoyé** (développement, tests, recette sans serveur de mail). Le back écrit seulement un avertissement.
4. **Texte brut, en français**, un seul format. Les liens sont absolus : `APP_ORIGIN` + chemin (`MailService.link`).
5. **Délais courts** : 10 s pour la connexion et l'accueil, 20 s pour la socket, pour qu'un serveur lent ne bloque pas une requête.
6. **Bibliothèque** : `nodemailer` (la référence pour Node, sans dépendance).

## Fait en P26

- C15, réponse à une candidature (G2) : le candidat reçoit « Candidature acceptée » ou « Candidature refusée ».

## Reste à faire en P26

- V6 : lien de réinitialisation du mot de passe (table de jetons, `schema`).
- G16 : e-mail récapitulatif aux acheteurs d'une commande gelée.
