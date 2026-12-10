---
paths:
  - "back/**/*.ts"
  - "back/prisma/**"
---
# Règles back
- NestJS : un dossier par module (`controller`, `service`, `module`, `dto`, `mapper`).
- Les DTO d'entrée utilisent `class-validator`. Ne pas copier les anciens DTO sans validation.
- Pas de `any` ni de `{}` comme type. Le lint est strict (`npx eslint`).
- Toute route qui crée, modifie ou supprime doit être protégée dès que l'authentification existe.
- Si `schema.prisma` change : suivre le skill `prisma-migration`.
- Vérifier avec : `cd back && npx prisma generate && npx eslint "{src,apps,libs,test}/**/*.ts" && npx jest && npm run build`.
