# Solalim

Plateforme web Solalim (PFE Polytech Montpellier, client Groupe ISIA / CIVAM). MVP le 12 février 2027.
Écrire aux humains en français simple et court. Structure, lancement et flux Git complets : `README.md`. Plugins, hooks et subagents : `docs/claude-code.md`.

# Commandes de contrôle (à lancer avant de dire « fini »)
- front (Node 22) : `cd front && npx eslint . && npm run type-check && npx vitest run && npm run build`
- back (Node 24) : `cd back && npx prisma generate && npx eslint "{src,apps,libs,test}/**/*.ts" && npx jest && npm run build`
- Un seul fichier de test : `cd front && npx vitest run <fichier>` ou `cd back && npx jest <fichier>`.
- Ne pas utiliser `npm run lint` : il a `--fix` et modifie les fichiers.

# Git
- Branche `feat/…`, `fix/…` ou `chore/…` depuis `development`. PR vers `development`, fusion en squash. Pour une release : skill `release`.
- Titre de PR et de commit : Conventional Commits **sans scope** (`feat: …`). Types : feat, fix, tech, refactor, improvement, chore, docs, style, test, revert.
- Commits et PR sous le nom GitHub de la personne qui lance Claude, jamais sous un compte « Claude ». Avant de committer, vérifier `git config user.name` et `git config user.email`. Pas de ligne `Co-Authored-By`.

# Règles
- Aucun secret dans le dépôt. `.env.example` sert de modèle.
- Si un hook bloque une action, lire son message et corriger la cause. Ne pas le contourner.
- Après un changement dans `.claude/hooks/` : `node --test .claude/hooks/hooks.test.mjs` (la CI ne le lance pas).
- Subagent `security-auditor` : lui demander de se limiter au code de la branche (il est écrit pour des audits larges).

# Pièges
- L'authentification n'existe pas encore : login et register font un `console.log`. Aucune route n'est protégée.
- L'URL des images est écrite en dur (`http://localhost/image`). Ne pas copier ce motif.
