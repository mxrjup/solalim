---
paths:
  - "back/**/*.ts"
  - "back/prisma/**"
---
# Règles back
- NestJS : un dossier par module (`controller`, `service`, `module`, `dto`).
- Les DTO d'entrée utilisent `class-validator`. Les anciens DTO n'ont pas de validation : ne pas les copier.
- Pas de `any` ni de `{}` comme type. Le lint est strict.
- Toute route qui crée, modifie ou supprime doit être protégée dès que l'authentification existe.
- Si `schema.prisma` change : suivre le skill `prisma-migration`.
- Les tests unitaires ne chargent pas le vrai paquet `minio` (une de ses dépendances est un module ESM) : `back/test/mocks/minio.ts` le remplace.
- `docker-compose.dev.yml` lance `prisma migrate deploy` au démarrage du back (il applique les migrations déjà écrites, il n'en crée aucune).
