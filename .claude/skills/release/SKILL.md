---
name: release
description: Publier une version vX.Y.Z (PR development vers main, puis tag).
disable-model-invocation: true
---
# Release

Argument : le numéro de version, par exemple `v0.1.0`.

1. Vérifier que `development` est à jour et que la CI y est verte.
2. Ouvrir la PR `chore: release <version>` (le titre doit suivre commitlint : `release:` est refusé) de `development` vers `main`. Ne pas la fusionner : un humain l'approuve et la fusionne en **merge commit**.
3. Après la fusion, poser le tag sur `main` et le pousser :
   `git fetch origin && git tag <version> origin/main && git push origin <version>`
4. Le workflow `release.yml` crée la release GitHub. Contrôler l'onglet Releases.
5. Ne jamais déplacer ni supprimer un tag publié.
