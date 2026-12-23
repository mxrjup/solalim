# Installer et déployer Solalim

Ce guide sert à mettre Solalim sur un serveur (recette ou production). Pour travailler sur le code, lire `README.md`.

## 1. Prérequis

- Un serveur Linux avec Docker et Docker Compose (version 2). Compter 2 Go de mémoire et 10 Go de disque au moins.
- `make` et `git`.
- Un nom de domaine qui pointe vers le serveur (enregistrement DNS `A`, et `AAAA` si le serveur a une IPv6).
- Un accès à Internet depuis le serveur : construction des images, et positions des communes (`geo.api.gouv.fr`).

## 2. HTTPS

Le cookie de session porte l'attribut `Secure` en production. Le site doit donc être servi en HTTPS, sinon la connexion ne marche pas (seul `localhost` fait exception).

La pile Docker sert du HTTP seulement : nginx écoute sur le port `HTTP_PORT` de l'hôte. Il faut un proxy qui gère le certificat devant nginx. Exemple avec Caddy (certificat Let's Encrypt automatique), non testé dans ce dépôt :

```
solalim.exemple.fr {
    reverse_proxy localhost:8080
}
```

Avec cet exemple, mettre `HTTP_PORT=8080` dans `.env`. Ne jamais publier d'autre port que celui de nginx : le back (3001), la base (5432) et MinIO (9000) restent dans le réseau Docker.

Avec un proxy devant nginx, il faut dire à nginx quel proxy il peut croire, sinon le back voit l'adresse du proxy pour tous les visiteurs et la limite d'essais de connexion (30 en 15 minutes) est partagée par tout le site.

1. Trouver l'adresse que nginx voit pour le proxy. Pour un proxy installé sur le serveur (comme Caddy ci-dessus), c'est la passerelle du réseau Docker : `docker network inspect <dossier>_app-network --format '{{(index .IPAM.Config 0).Gateway}}'` (par exemple `172.18.0.1`). Pour un proxy dans un autre conteneur ou sur une autre machine, c'est son adresse.
2. Mettre cette adresse (ou le réseau du proxy seulement, `172.18.0.0/16`) dans `.env` : `TRUSTED_PROXY=172.18.0.1`. Une seule valeur. Jamais `0.0.0.0/0` ni un réseau qui contient des visiteurs : ils seraient crus sur leur `X-Forwarded-For`.
3. `make deploy REF=...` (ou `make build-prod start-prod`). nginx lit alors `X-Forwarded-For` **seulement** pour une requête qui vient de cette adresse, et prend l'adresse la plus à droite qui n'est pas celle du proxy. Une valeur écrite par un visiteur n'est jamais utilisée.
4. Fermer le port `HTTP_PORT` au pare-feu pour tout le monde sauf le proxy. Avec un proxy sur le même serveur, Docker peut montrer à nginx la passerelle comme source d'une connexion venue de l'extérieur (par exemple en IPv6) : un visiteur qui atteint ce port sans passer par le proxy serait alors cru sur son `X-Forwarded-For`.
5. Vérifier (`docs/recette.md`, section 3) : deux personnes sur deux réseaux n'ont pas la même limite.

Sans proxy devant nginx, laisser `TRUSTED_PROXY` absent : la valeur par défaut (`127.0.0.1`) ne correspond à aucune requête venue de l'extérieur. Voir l'ADR 0005, section « IP réelle ».

## 3. Fichier `.env`

```bash
git clone https://github.com/mxrjup/solalim.git
cd solalim
cp .env.example .env
```

Changer au moins ces variables dans `.env` :

| Variable | Valeur |
| --- | --- |
| `HTTP_PORT` | Port de l'hôte où nginx écoute (par exemple `8080` derrière un proxy). |
| `APP_ORIGIN` | L'adresse exacte que le navigateur ouvre, sans `/` final : `https://solalim.exemple.fr`. Une écriture depuis une autre origine reçoit 403. |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_NAME` | Identifiants de la base. Mettre un mot de passe long et unique. |
| `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD` | Compte de MinIO (images). Mot de passe long et unique. |
| `VITE_API_BASE_URL` | `/api` (nginx sert l'API). Lue à la construction de l'image du front. |
| `MINIO_PUBLIC_URL` | `/image` (nginx sert les images). |
| `FEATURE_PARITE`, `VITE_FEATURE_PARITE` | `false` avant la version 1.0.0. |

### E-mails (facultatif avant la parité)

Le back envoie des e-mails seulement si `SMTP_HOST` est rempli (mot de passe oublié, réponse à une candidature, récapitulatif d'une commande, ADR 0009). Sans lui, rien ne part : le back écrit seulement qu'il n'a pas envoyé. Avec le drapeau de parité éteint (le MVP), aucune de ces fonctions n'est ouverte : on peut laisser ces lignes vides.

| Variable | Valeur |
| --- | --- |
| `SMTP_HOST` | Serveur d'envoi (par exemple `smtp.exemple.fr`). Vide : aucun e-mail. |
| `SMTP_PORT` | `587` par défaut. |
| `SMTP_SECURE` | `false` par défaut (STARTTLS sur le port 587). `true` pour TLS direct (port 465). En production avec `false`, le back exige STARTTLS : un serveur sans TLS est refusé. |
| `SMTP_USER`, `SMTP_PASSWORD` | Compte d'envoi, si le serveur en demande un. Les deux vont ensemble : l'un sans l'autre, le back refuse de démarrer. |
| `SMTP_FROM` | Adresse d'envoi sur une seule ligne, par exemple `"Solalim <noreply@solalim.exemple.fr>"`. **Obligatoire** si `SMTP_HOST` est rempli : le back refuse de démarrer sans elle. |
| `MAIL_SUBJECT_PREFIX` | Début du sujet de chaque e-mail (60 caractères au plus). Par défaut : `[Circuits Courts Civam]`. |

Ne pas définir `SEED_PASSWORD` dans `.env` (voir le seed, section 5). Ne jamais committer `.env`. Le back vérifie chaque variable au démarrage et refuse de démarrer si l'une manque.

Si vous changez `VITE_API_BASE_URL` ou `VITE_FEATURE_PARITE`, reconstruire les images (`make build-prod`).

## 4. Premier lancement

```bash
make build-prod     # construit les images (MinIO est construit depuis les sources : quelques minutes)
make start-prod     # lance les conteneurs en arrière-plan
docker compose ps   # tous les services doivent être « healthy » ou « running »
```

Le back applique les migrations de la base à chaque démarrage. Vérifier que l'API répond :

```bash
curl -s http://localhost:8080/api/health
```

Une réponse 200 veut dire que la base et MinIO répondent. Remplacer `8080` par la valeur de `HTTP_PORT`.

## 5. Données de départ

Les commandes s'exécutent dans le conteneur du back, une fois, dans cet ordre.

1. **Communes de France.** Elles servent à placer chaque réseau.
   ```bash
   docker compose exec solalim-back npm run import-communes
   ```
   On peut relancer la commande sans créer de doublon. Si le serveur n'a pas accès à `geo.api.gouv.fr`, les communes sont chargées sans position. À chaque lancement, la commande donne aussi le centre de sa commune à chaque réseau qui n'a pas de position ; une coordonnée déjà écrite n'est jamais changée. Un réseau peut aussi être placé à la main dans son formulaire (champ « Position »).

2. **Premier admin national.**
   ```bash
   docker compose exec solalim-back npm run create-admin -- --email nom@exemple.fr
   ```
   La commande affiche un mot de passe temporaire, une seule fois. Il vaut 7 jours. L'admin le change à sa première connexion.

3. **Jeu d'essai (seed), recette seulement.** Le seed crée des comptes et des réseaux fictifs avec un mot de passe commun. Le back de production le refuse (`NODE_ENV=production`). Pour une recette, passer les deux variables à la commande, sans les écrire dans `.env` :
   ```bash
   docker compose exec -e NODE_ENV=test -e SEED_PASSWORD='<12 caractères au moins>' solalim-back npm run seed
   ```
   Ne jamais le faire sur la production : les comptes d'essai ont des rôles d'admin. Relancer le seed remet leur mot de passe à la valeur donnée.

## 6. Mettre à jour

Raccourci : `make deploy REF=<tag>` fait les étapes ci-dessous et vérifie `/api/health`. Liste de contrôle de la recette : `docs/recette.md`.

```bash
make backup                 # avant tout
git pull
make build-prod
make start-prod             # recrée les conteneurs ; le back applique les nouvelles migrations
```

Puis ouvrir le site et lancer `curl` sur `/api/health`. Si la mise à jour échoue, revenir à la version précédente (`git checkout <tag>`, `make build-prod`, `make start-prod`) et, si une migration a changé la base, restaurer la sauvegarde (section 7).

## 7. Sauvegarde et restauration

- `make backup` copie la base (`pg_dump`) et les images de MinIO dans `backups/`, avec la date dans le nom. Les conteneurs doivent tourner.
- `make restore DB=backups/db-<date>.dump MINIO=backups/minio-<date>.tar` remet la base et les images.
- Planifier `make backup` chaque nuit (par exemple avec `cron`) et copier `backups/` hors du serveur.
- Restaurer une sauvegarde faite au même niveau de migration : une table créée après la sauvegarde reste en place.
- Faire un essai de restauration sur un autre serveur avant d'en avoir besoin.

Le détail des cas d'échec est dans `README.md`, section « Sauvegarde et restauration ».

## 8. Dépannage

| Symptôme | Cause probable | Action |
| --- | --- | --- |
| Le back ne démarre pas, le journal cite une variable | Variable absente ou mal formée dans `.env` | Corriger `.env`, puis `make start-prod`. `docker compose logs solalim-back` montre laquelle. |
| La connexion semble réussir mais le site me déconnecte | Site ouvert en HTTP : le cookie `Secure` est refusé | Servir le site en HTTPS (section 2). |
| Toute écriture répond 403 | `APP_ORIGIN` ne vaut pas l'adresse ouverte dans le navigateur (`www.` ou non, port, `https`) | Corriger `APP_ORIGIN`, puis `make start-prod`. |
| Les images ne s'affichent pas | MinIO arrêté, ou volume d'une ancienne image MinIO | `docker compose logs minIO`. Pour un ancien volume, voir l'ADR 0004. |
| Les communes n'ont pas de position | `geo.api.gouv.fr` n'était pas joignable pendant l'import | Relancer `npm run import-communes` quand le serveur a Internet. |
| Une page blanche après une mise à jour | Le navigateur garde l'ancienne version | Recharger sans cache. nginx marque `index.html` en `no-cache`. |
| 429 à la connexion | Trop d'essais depuis la même adresse | Attendre. Si cela touche tout le monde, vérifier `TRUSTED_PROXY` (section 2). |
| `docker compose ps` montre un service « unhealthy » | Base ou MinIO ne répond pas | `docker compose logs <service>`, puis `make start-prod`. |

Pour voir les journaux en continu : `make logs`. Pour tout arrêter sans perdre les données : `make stop-prod` (ne jamais ajouter `-v` : il efface les volumes).
