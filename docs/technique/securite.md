# Sécurité

Source : ADR 0005 et `SECURITY.md`. Résumé de ce qui est en place.

| Sujet | Ce que fait le code |
| --- | --- |
| Session | Table `Session`, cookie `HttpOnly`, `SameSite=Lax`, `Secure` et préfixe `__Host-` hors développement. 8 h sans activité, 7 jours au plus. Une nouvelle session à chaque connexion. Le jeton n'est jamais stocké (seulement son SHA-256). |
| Garde global | Lit le cookie, relit rôle, régions et adhésions en base à chaque requête (un changement de droits agit tout de suite). Refus par défaut (`@Public()` pour ouvrir). |
| CSRF | Cookie `SameSite=Lax` et contrôle de l'en-tête `Origin` sur toute écriture. |
| Mots de passe | `scrypt` de Node. Mot de passe temporaire de 16 caractères, valable 7 jours, à changer à la première connexion. |
| Connexion | Limite d'essais (`@nestjs/throttler`), en mémoire (une seule instance). Le back fait confiance à un seul saut (`trust proxy`, celui de nginx). Derrière un proxy HTTPS, nginx lit l'adresse réelle du visiteur dans `X-Forwarded-For` seulement si la requête vient de `TRUSTED_PROXY` : voir `docs/installation.md`, section 2. |
| Lectures publiques | 300 requêtes par minute, par adresse et par route (`PublicThrottlerGuard`), en mémoire. Au-delà : 429. Derrière un proxy, régler `TRUSTED_PROXY`, sinon tous les visiteurs partagent la même limite. |
| Droits | `PermissionService` : une matrice rôle × action × région (ADR 0005, section 7). Hors périmètre, un compte ou un réseau caché répond 404. |
| Inscription publique | `POST /auth/register` (V4) : route publique, mais de parité (404 drapeau éteint). Mêmes limites d'essais que la connexion. Un compte créé ainsi n'a aucun droit : il demande ensuite à entrer dans un réseau. |
| Mot de passe oublié | `POST /auth/password/forgot` et `/reset` (V6, ADR 0009), de parité. `/forgot` répond toujours 204, adresse connue ou non ; seul un compte actif reçoit un lien, un par tranche de 5 minutes. Le lien vit 1 heure, ne sert qu'une fois et est dans le fragment de l'adresse (jamais envoyé au serveur). Seule l'empreinte SHA-256 du jeton est en base. Choisir un nouveau mot de passe par le lien ferme toutes les sessions du compte. |
| Session de support | `POST /auth/impersonate/:userId` (admin national, de parité) : session de 1 h en **lecture seule** « en tant que » un compte, pour l'aider. Toute écriture répond 403 `IMPERSONATION_READ_ONLY`, sauf `POST /auth/impersonate/stop` et la déconnexion. La cible ne peut pas être un admin national, un compte arrêté ou un compte au mot de passe temporaire. La session tombe si l'admin est arrêté ou n'est plus admin national. Chaque début et fin est écrit dans le journal. |
| Comptes | Pas d'auto-action dangereuse (`SELF_ACTION`), jamais de dernier admin national perdu (`LAST_NATIONAL_ADMIN`), écritures gardées par l'état lu (`CONCURRENT_CHANGE`). |
| Journal | `JournalEntry` : qui, quoi, sur quoi. Aucune donnée personnelle dans `details`. L'effacement d'un compte vide aussi les détails des lignes qui le concernent. |
| Images | Type vérifié par signature (pas par l'extension), 5 Mo au plus, clé aléatoire. nginx les sert avec `sandbox` et sans exécution. |
| En-têtes | nginx pose `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`. |
| Secrets | Aucun dans le dépôt. `.env` n'est jamais committé (`.env.example` sert de modèle). Le back refuse de démarrer si une variable manque. |

Les routes de parité sont éteintes dans le MVP (`FEATURE_PARITE`, 404) : l'inscription publique, le mot de passe oublié et la session de support n'existent donc pas tant que le drapeau est éteint.

Limites connues : compteur de connexion en mémoire ; `EMAIL_TAKEN` révèle qu'une adresse existe à un admin qui crée un compte (voulu, ADR 0005) ; le TLS est géré hors du dépôt.

Un audit de sécurité large est dans `docs/audit-2026-12.md`.
