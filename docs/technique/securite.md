# Sécurité

Source : ADR 0005 et `SECURITY.md`. Résumé de ce qui est en place.

| Sujet | Ce que fait le code |
| --- | --- |
| Session | Table `Session`, cookie `HttpOnly`, `SameSite=Lax`, `Secure` et préfixe `__Host-` hors développement. 8 h sans activité, 7 jours au plus. Une nouvelle session à chaque connexion. Le jeton n'est jamais stocké (seulement son SHA-256). |
| Garde global | Lit le cookie, relit rôle, régions et adhésions en base à chaque requête (un changement de droits agit tout de suite). Refus par défaut (`@Public()` pour ouvrir). |
| CSRF | Cookie `SameSite=Lax` et contrôle de l'en-tête `Origin` sur toute écriture. |
| Mots de passe | `scrypt` de Node. Mot de passe temporaire de 16 caractères, valable 7 jours, à changer à la première connexion. |
| Connexion | Limite d'essais (`@nestjs/throttler`), en mémoire (une seule instance). Le back fait confiance à un seul saut (`trust proxy`, celui de nginx). Derrière un proxy HTTPS, nginx lit l'adresse réelle du visiteur dans `X-Forwarded-For` seulement si la requête vient de `TRUSTED_PROXY` : voir `docs/installation.md`, section 2. |
| Droits | `PermissionService` : une matrice rôle × action × région (ADR 0005, section 7). Hors périmètre, un compte ou un réseau caché répond 404. |
| Comptes | Pas d'auto-action dangereuse (`SELF_ACTION`), jamais de dernier admin national perdu (`LAST_NATIONAL_ADMIN`), écritures gardées par l'état lu (`CONCURRENT_CHANGE`). |
| Journal | `JournalEntry` : qui, quoi, sur quoi. Aucune donnée personnelle dans `details`. L'effacement d'un compte vide aussi les détails des lignes qui le concernent. |
| Images | Type vérifié par signature (pas par l'extension), 5 Mo au plus, clé aléatoire. nginx les sert avec `sandbox` et sans exécution. |
| En-têtes | nginx pose `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`. |
| Secrets | Aucun dans le dépôt. `.env` n'est jamais committé (`.env.example` sert de modèle). Le back refuse de démarrer si une variable manque. |

Limites connues : compteur de connexion en mémoire ; `EMAIL_TAKEN` révèle qu'une adresse existe à un admin qui crée un compte (voulu, ADR 0005) ; le TLS est géré hors du dépôt.

Un audit de sécurité large est dans `docs/audit-2026-12.md`.
