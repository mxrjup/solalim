---
paths:
  - "front/**/*.{vue,ts}"
---
# Règles front
- Vue 3 avec `<script setup lang="ts">`. Un module par fonction dans `src/modules/<nom>/` (components, services, store, types, views).
- Les appels HTTP passent par l'instance axios de `src/config/axios.ts`. Pas d'URL en dur.
- RGAA : une page touchée doit rester conforme. Chaque champ a un `label`, chaque image un `alt`, la navigation marche au clavier.
- Revue d'accessibilité avec le subagent `accessibility-tester` : lui demander de citer le critère RGAA, pas WCAG.
