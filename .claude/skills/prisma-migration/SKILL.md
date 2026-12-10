---
name: prisma-migration
description: Changer le schéma Prisma et créer la migration. À utiliser quand back/prisma/schema.prisma change.
---
# Changer le schéma Prisma

1. Modifier `back/prisma/schema.prisma`.
2. Lancer une base PostgreSQL vide : `make dev-db`.
3. Dans `back/`, avec les variables `POSTGRES_*` du `.env` : `npx prisma migrate dev --name <sujet_court>`.
4. Lire le fichier `back/prisma/migrations/<date>_<sujet>/migration.sql`. Vérifier qu'il ne supprime aucune donnée par erreur.
5. `npx prisma generate`, puis `npm run build`.
6. Committer le schéma **et** le dossier de migration dans la même PR.
7. Ne jamais modifier ni supprimer une migration déjà fusionnée. Créer une nouvelle migration.
8. Vérifier : `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` ne doit montrer aucune différence.
