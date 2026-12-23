# Déployer en recette : liste de contrôle

But : mettre une version de Solalim sur le serveur de recette et vérifier qu'elle marche. Le détail de chaque commande est dans `docs/installation.md`. Cocher chaque ligne dans l'issue du déploiement.

## 1. Avant le premier déploiement (une fois)

- [ ] Le serveur a Docker et Docker Compose v2 (`docker compose version`).
- [ ] Le nom de domaine pointe vers le serveur.
- [ ] HTTPS marche devant nginx (`installation.md`, section 2), et `TRUSTED_PROXY` dans `.env` vaut l'adresse du proxy vue par nginx.
- [ ] Le dépôt est cloné sur le serveur.
- [ ] `.env` est rempli à partir de `.env.example` (`installation.md`, section 3). `APP_ORIGIN` vaut l'adresse exacte, en `https`. `COOKIE_SECURE` n'est pas à changer : `docker-compose.yml` ne le transmet pas, et la valeur par défaut est déjà bonne en production (cookie `Secure` avec préfixe `__Host-`). Le back refuse `COOKIE_SECURE=false` en production. `FEATURE_PARITE=false` et `VITE_FEATURE_PARITE=false` avant la version 1.0.0. `SEED_PASSWORD` est absent.
- [ ] Les mots de passe de `.env` sont longs et uniques. `.env` n'est lisible que par son propriétaire (`chmod 600 .env`).
- [ ] La sauvegarde de nuit est planifiée (`make backup` dans `cron`) et `backups/` est copié hors du serveur.

## 2. Déployer une version

```bash
make deploy REF=v1.0.0
```

La commande fait, dans l'ordre :

1. Refuser si `.env` manque ou si un fichier suivi est modifié.
2. Sauvegarder la base et les images (`make backup`), si la pile tourne.
3. Passer le dépôt à la version `REF` (tag ou commit).
4. Construire les images, lancer les conteneurs, attendre leurs contrôles de santé.
5. Vérifier que `http://localhost:<HTTP_PORT>/api/health` répond 200.

En cas d'échec, elle affiche le retour arrière : revenir à la version d'avant (`git checkout <commit affiché>`, puis `make build-prod start-prod`). Si une migration a tourné, restaurer aussi la sauvegarde faite au début du déploiement : `make restore DB=backups/db-<date>.dump MINIO=backups/minio-<date>.tar` (`installation.md`, section 7).

Premier déploiement seulement : charger les communes, créer le premier admin national, et si besoin le jeu d'essai (`installation.md`, section 5).

## 3. Vérifier après chaque déploiement (10 minutes)

Dans un navigateur, sur l'adresse de recette :

- [ ] La page d'accueil s'ouvre en HTTPS, sans erreur dans la console.
- [ ] La liste des réseaux s'affiche et la pagination marche.
- [ ] La carte des réseaux s'affiche.
- [ ] Le détail d'un réseau s'ouvre, avec son image.
- [ ] La connexion marche avec un compte admin. Un mauvais mot de passe affiche une erreur.
- [ ] Un admin crée un réseau avec une image, le modifie, puis le supprime.
- [ ] Un admin crée un compte. Le mot de passe temporaire s'affiche une fois. Ce compte doit changer son mot de passe à la première connexion.
- [ ] La page d'aide s'ouvre et décrit les écrans de la version.
- [ ] La déconnexion marche. Une page réservée renvoie alors vers la connexion.
- [ ] Les écrans de parité sont absents (drapeau éteint) avant la version 1.0.0.

En ligne de commande :

- [ ] `docker compose ps` : tous les services sont `healthy` ou `running`.
- [ ] `docker compose logs solalim-back --since 10m` : aucune erreur.
- [ ] `curl -sI https://<adresse>/` : en-têtes de sécurité présents, `index.html` en `no-cache`.
- [ ] Le port `HTTP_PORT` est fermé de l'extérieur : `curl -m 5 http://<adresse publique, IPv4 puis IPv6>:<HTTP_PORT>/` échoue depuis un autre réseau (seul le proxy y accède).
- [ ] Adresse des visiteurs (seulement avec un proxy devant nginx, `TRUSTED_PROXY` rempli) : depuis deux réseaux différents (par exemple un téléphone en 4G et le poste), 6 mauvais mots de passe avec un même e-mail depuis le premier réseau donnent 429, et une connexion depuis le second reste possible.

## 4. Après la vérification

- [ ] Noter dans l'issue du déploiement : la version, la date, le résultat de chaque ligne.
- [ ] Chaque problème trouvé : une issue avec les labels `bug` et `priorité`, et le label du domaine.
- [ ] Prévenir les testeurs (Sabine pour la recette du MVP).
