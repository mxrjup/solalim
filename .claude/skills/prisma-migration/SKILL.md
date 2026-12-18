---
name: prisma-migration
description: Changer le schéma Prisma et créer la migration. À utiliser quand back/prisma/schema.prisma change.
---
# Changer le schéma Prisma

1. Modifier `back/prisma/schema.prisma`.
2. Lancer une base PostgreSQL vide : `make dev-db` (poste local, Docker). **Session cloud** : pas de Docker ni de `.env`, voir « Variante cloud » plus bas.
3. Dans `back/`, avec les variables `POSTGRES_*` du `.env` (en cloud : variables d'environnement) : `npx prisma migrate dev --name <sujet_court>`.
4. Lire le fichier `back/prisma/migrations/<date>_<sujet>/migration.sql`. Vérifier qu'il ne supprime aucune donnée par erreur.
5. `npx prisma generate`, puis `npm run build`.
6. Committer le schéma **et** le dossier de migration dans la même PR.
7. Ne jamais modifier ni supprimer une migration déjà fusionnée. Créer une nouvelle migration.
8. Vérifier : `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` ne doit montrer aucune différence.

## Variante cloud (PostgreSQL 16 local, sans Docker ni `.env`)

Ne jamais créer ni lire `.env` (le hook `protect-files` le bloque). La base est jetable et n'écoute que sur `localhost` de cette VM. Les binaires PostgreSQL 16 sont dans `/usr/lib/postgresql/16/bin`. PostgreSQL refuse de tourner en root : utiliser l'utilisateur `postgres`.

```bash
PGBIN=/usr/lib/postgresql/16/bin
D=$(mktemp -d /tmp/pg.XXXX) && chmod 755 "$D" && chown postgres "$D"
su postgres -c "$PGBIN/initdb -D $D/data -A trust >/dev/null && $PGBIN/pg_ctl -D $D/data -o '-p 5433 -k $D' -l $D/log -w start"
$PGBIN/createdb -h localhost -p 5433 -U postgres solalim_dev
cd back
export POSTGRES_HOST=localhost POSTGRES_PORT=5433 POSTGRES_USER=postgres POSTGRES_PASSWORD=x POSTGRES_NAME=solalim_dev
npx prisma migrate dev --name <sujet_court>   # puis les étapes 4 à 8
```

À la fin, arrêter la base : `su postgres -c "$PGBIN/pg_ctl -D $D/data stop -m fast"` et supprimer `$D`. Les variables ne sont que pour cette commande : elles ne vont dans aucun fichier.
