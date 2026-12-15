# ADR 0004 : construire l'image MinIO depuis les sources (solution d'attente)

Date : 2026-12-11. Statut : **accepté** par Marius le 2026-12-11 pour le MVP. Suite : [issue #83](https://github.com/mxrjup/solalim/issues/83) (réévaluer le stockage objet avant la recette).

## Contexte

Les fichiers compose utilisaient `minio/minio:latest`. Cette image n'existe plus : `docker pull minio/minio:latest` répond « pull access denied … repository does not exist », et `quay.io/minio/minio` répond 401. MinIO ne publie plus l'édition communautaire qu'en sources depuis octobre 2025, et a retiré ses images en 2026. Sans image, `make dev` et la prod ne démarrent pas.

La dernière version communautaire est `RELEASE.2025-10-15T17-29-55Z`. Elle ne recevra plus de correctif de sécurité.

Le back parle S3 avec le client `minio` (npm) : bucket, politique de lecture publique, `putObject`, `removeObject`. Tout serveur compatible S3 qui gère les politiques de bucket convient, avec peu de code changé.

## Options

1. **Construire MinIO depuis les sources** de la dernière version communautaire (`docker/minio/Dockerfile`, `git clone` du tag figé puis `go build`, vérifié par le `go.sum` du dépôt). Aucun code applicatif changé. Coût : un build Go de quelques minutes, un serveur sans correctifs futurs.
2. **Passer à un autre serveur S3** maintenu : SeaweedFS (Apache 2.0, mûr, gère les politiques de bucket) ou Garage (AGPL, léger, pas de politique de bucket : il faudrait un autre mode de lecture publique). Coût : changer les fichiers compose, tester le client `minio` contre ce serveur, revoir la politique publique.
3. **Utiliser une image tierce** (fork communautaire, image Chainguard payante, AIStor gratuit sous licence propriétaire). Coût : dépendre d'un tiers dont on ne maîtrise ni la licence ni la durée.

## Choix

Option 1, parce qu'elle ne remplace pas le pilier et débloque tout de suite le dev, la CI et la preuve bout en bout. Le risque est réduit : l'API S3 n'est pas publiée (seul nginx est exposé, et `/image/` n'accepte que `GET` et `HEAD`).

Le choix final (SeaweedFS, Garage ou un S3 hébergé comme OVH ou Scaleway) se fait quand l'hébergeur de la recette est connu (issue #83).

## Coût de la migration

Ajouté : `docker/minio/Dockerfile` (build multi-étapes, binaire statique dans Alpine, utilisateur non root). Dans les deux fichiers compose, `image: minio/minio:latest` devient `build: ./docker/minio`, et le healthcheck utilise `wget` (l'image n'a pas `curl`). Le volume de données ne change pas : les données existantes sont gardées. Mais l'ancienne image tournait en root, la nouvelle tourne avec l'utilisateur `minio` (uid 1000). Un volume créé par l'ancienne image doit changer de propriétaire une fois, sinon MinIO ne peut pas écrire :

```bash
docker compose -f docker-compose.dev.yml run --rm --no-deps --user root --entrypoint chown minIO -R minio /data
```

(Avec `docker-compose.yml` pour la prod.)
