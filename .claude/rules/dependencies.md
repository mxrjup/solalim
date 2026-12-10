---
paths:
  - "front/package.json"
  - "back/package.json"
---
# Règles dépendances
- Les failles npm sont corrigées par `overrides` dans les deux `package.json`. Ne pas les retirer sans lancer `npm audit`.
- Reste `stream-json`, via `minio` (minio ne l'utilise pas) : faille connue (PR #68).
- Ne pas modifier `package-lock.json` à la main : `npm install` ou `npm ci`.
