# Tests, intégration continue, release

## Tests

| Où | Outil | Commande | Remarque |
| --- | --- | --- | --- |
| Front | Vitest (jsdom), Vue Test Utils | `cd front && npx vitest run` | Fichiers `src/**/__tests__/*.spec.ts` |
| Back | Jest en ESM | `cd back && npm test` | Node 24 et `--experimental-vm-modules` : `npx jest` seul échoue. Le paquet `minio` est remplacé par `back/test/mocks/minio.ts` |
| Un seul fichier | | `npx vitest run <fichier>` / `npm test -- <fichier>` | |
| Bout en bout | Playwright | `cd front && npm run e2e` | Contre la pile Docker complète (job `e2e`, PR #263) ; fichiers `front/e2e/*.e2e.ts` |

Contrôles complets avant de dire « fini » (aussi dans `CLAUDE.md`) :

```bash
cd front && npx eslint . && npm run type-check && npx vitest run && npm run build
cd back && npx prisma generate && npx eslint "{src,apps,libs,test}/**/*.ts" && npm test && npm run build
```

Ne pas lancer `npm run lint` : il corrige les fichiers (`--fix`).

Les tests HTTP du back montent le vrai contrôleur et les vrais gardes avec une base simulée ; les droits sont testés par rôle.

## Intégration continue (`.github/workflows/ci.yml`)

| Job | Contrôle |
| --- | --- |
| `front` | Titre de la PR (Conventional Commits), eslint, types, Vitest, build |
| `back` | `prisma validate`, migrations sur base vide, schéma = migrations, eslint, Jest, build |
| `docker` | Les fichiers compose sont valides, les images se construisent |
| `e2e` (2 fois) | Pile Docker complète, import des communes, seed, tests Playwright. Deux piles en parallèle : drapeau de parité **allumé** (tous les tests) et **éteint** (le MVP tel que livré : tests MVP et `parity-off.e2e.ts`, qui vérifie que les pages, les routes et les liens de parité sont cachés) |
| `ci-ok` | Résume les jobs : c'est la seule vérification que les rulesets exigent |

Ne jamais ajouter de filtre `paths:` au workflow : `ci-ok` doit toujours tourner.

## Flux Git et release

- Branches `feat/…`, `fix/…`, `chore/…` depuis `development`, PR vers `development`, fusion en squash, titre de PR en Conventional Commits sans scope.
- Release : PR `chore: release vX.Y.Z` de `development` vers `main` (merge commit), puis tag `vX.Y.Z` posé depuis un poste. `release.yml` crée la release GitHub. Détail : `README.md` et skill `release`.
- Hotfix : branche depuis `main`, PR vers `main`, puis retour dans `development`.
