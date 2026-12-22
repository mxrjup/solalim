# Décisions à prendre avant d'allumer la parité

Date : 22 décembre 2026. Tâche : #398. La parité (issue #194, P32) allume des fonctions qui montrent ou gardent des données de personnes. Chaque point ci-dessous est écrit dans le code ou dans un ADR comme une hypothèse. Un humain doit la confirmer. Tant qu'il ne l'a pas fait, le drapeau `FEATURE_PARITE` reste éteint.

Pour chaque point : la question, la réponse recommandée, et l'effet de chaque choix.

## Pour Sabine (par Marius)

### 1. Producteurs sur la carte
**Question.** Le nom d'un producteur et sa position sont-ils publics sur la carte et sur sa fiche ? Un référent ou un admin peut-il écrire cette position ?
**Recommandé.** Oui, avec une position choisie par le producteur (souvent l'adresse de sa ferme, pas de sa maison) et un journal de toute écriture faite par un autre compte (voir #395). Pas d'e-mail ni de téléphone sur la fiche.
**Effet.**
- *Oui comme recommandé* : la carte des producteurs est utile aux visiteurs. Il faut #395 avant l'allumage.
- *Oui sans journal* : plus simple, mais personne ne peut dire qui a mis une position.
- *Non* : on enlève la carte des producteurs et la position (le texte et l'image de la fiche restent). Petite PR.
**Source.** ADR 0008, section 11.

### 2. Annuaire d'un réseau
**Question.** Tous les membres d'un réseau voient-ils l'e-mail et le téléphone des référents et des producteurs de ce réseau, et des admins de sous-groupe de leur propre sous-groupe ?
**Recommandé.** Oui : l'annuaire sert à joindre les responsables. Les acheteurs ne voient jamais les données des autres acheteurs. Un simple candidat ne voit rien.
**Effet.**
- *Oui* : rien à changer.
- *Non, seulement les noms* : on enlève l'e-mail et le téléphone de la vue « membre » (petite PR back et front). Les membres écrivent alors par un autre moyen.
**Source.** ADR 0008, tableau des routes (annuaire), commentaire de #178.

### 4. Documents téléversés
**Question.** L'app actuelle a une page `/documents/` (fichiers déposés par l'admin). Solalim ne la reprend pas. Sabine en a-t-elle besoin ?
**Recommandé.** Demander. Si elle n'en a pas besoin, on l'écrit comme écart voulu (la règle « aucune régression » demande son accord). Si oui, c'est une tâche de plus (stockage des fichiers, droits, taille, types).
**Effet.**
- *Pas besoin* : on ferme le sujet, une ligne dans l'inventaire.
- *Besoin* : une issue `feat: upload documents`, à placer dans le plan (effort moyen : sécurité des fichiers déposés).
**Source.** Inventaire A9, commentaire de #188.

### 6. Écarts voulus avec l'app actuelle
**Question.** Sabine accepte-t-elle ces cinq différences ?
1. Le classement des acheteurs est calculé à la demande, pas la nuit (T2). Le résultat est le même.
2. La session de support est en lecture seule (A6) : l'admin voit ce que voit la personne, mais n'écrit pas à sa place. Raison : le journal doit dire qui a fait quoi.
3. Une commande qui a des achats ne se supprime pas du tout (G10). Dans l'app actuelle, seul l'admin de la base pouvait la supprimer. On la termine.
4. Pas d'accès direct à la base (A10) : tout passe par l'application. Les sous-groupes se créent dans l'écran du réseau, ce qui n'était possible que par l'admin de la base.
**Recommandé.** Accepter les cinq.
**Effet.** *Refus d'un point* : une PR pour le point refusé (le 2 et le 3 sont les plus chers).
5. Une connexion refusée n'écrit que l'identifiant du compte quand il existe, jamais l'adresse saisie (T14) : une faute de frappe pourrait être un mot de passe.
**Source.** ADR 0005 (section 9 et ligne sur T14), ADR 0008 sections 1, 2 et 7. Le classement (écart 1 ci-dessus) est « à confirmer par l'agent M » dans l'ADR ; on le montre aussi à Sabine parce qu'il change la page du classement.

### 7. Inscription sans vérification de l'adresse e-mail
**Question.** Une personne qui s'inscrit (V4) n'a pas à prouver son adresse par un lien. Le compte n'a aucun droit tant qu'un référent ne l'a pas accepté dans un réseau. Est-ce assez ?
**Recommandé.** Oui pour la première version : le risque est un faux compte sans droit. La vérification par lien est une tâche de plus, après la parité.
**Effet.**
- *Oui* : rien à changer.
- *Non* : une PR de plus (jeton par e-mail, comme le mot de passe oublié). Elle demande le serveur d'envoi du point 3.
**Source.** ADR 0005 (inscription), ADR 0009.

## Pour Marius et Wassim

### 3. Serveur d'envoi d'e-mails
**Question.** Quel serveur SMTP envoie les e-mails (mot de passe oublié, réponse à une candidature, récapitulatif d'une commande) ?
**Recommandé.** Le serveur de l'hébergeur retenu, ou un service d'envoi du CIVAM ou d'ISIA. On donne ses valeurs dans `.env` (`SMTP_*`, voir `.env.example` et l'ADR 0009, décision 2). Aucune donnée ne passe par un service qu'on n'a pas choisi.
**Effet.** Sans serveur, rien ne part : le mot de passe oublié ne marche pas, et les réponses aux candidatures et les récapitulatifs ne sont pas envoyés. C'est un blocage pour allumer la parité.
**Source.** ADR 0009, plan section H (#196 annulée).

### 5. Statut des ADR 0005, 0008 et 0009
**Question.** Ces trois ADR sont encore « proposé ». Les approuve-t-on ?
**Recommandé.** Oui, après relecture : le code les suit déjà. Les écarts connus sont dans les points 1, 2 et 6 ci-dessus, à écrire dans l'ADR concerné quand Sabine a répondu.
**Effet.** Approuver passe le statut à « accepté » (une PR par ADR, relue par l'autre personne). Un agent ne peut pas approuver à la place d'un humain.

## À faire avant l'allumage (tâche, pas décision)
Effacer l'image d'un compte effacé : l'objet MinIO de la fiche producteur reste après l'effacement du compte (ADR 0008, section 11). C'est la purge des images orphelines (#394).

## Après les réponses
- Écrire chaque réponse dans l'ADR concerné (une PR).
- Fermer les issues `humain` créées pour ces points.
- Puis #194 peut avancer.
