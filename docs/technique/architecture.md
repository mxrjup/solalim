# Architecture

```
navigateur ──HTTP(S)──> proxy TLS (hors dépôt) ──> nginx ──┬── /          fichiers du front (SPA Vue, statique)
                                                           ├── /api/      ──> back NestJS (port 3001, interne)
                                                           └── /image/    ──> MinIO (lecture seule, interne)
                                              back ──> PostgreSQL (Prisma)   back ──> MinIO (S3)
```

Seul nginx est publié (`HTTP_PORT`). La base, MinIO et le back restent dans le réseau Docker (`docker-compose.yml`).

## Éléments

| Élément | Choix | Où |
| --- | --- | --- |
| Front | Vue 3, TypeScript, Vite, Pinia, vue-router, axios. SPA sans rendu serveur (ADR 0001). | `front/src/` : un module par fonction dans `modules/<nom>/` (components, services, store, types, views) |
| Back | NestJS 12 (ESM), Prisma 7, `class-validator` | `back/src/` : un dossier par module : `auth`, `user`, `network`, `communes`, `journal`, `minio`, `health`, `config`, `seed`, et, pour la parité, `member` (membres et annuaire), `candidacy`, `subgroup`, `delivery` (commandes, produits, achats, exports, récapitulatif par e-mail), `message`, `producer`, `page`, `mail` |
| Base | PostgreSQL 18 | `back/prisma/` (schéma et migrations) |
| Images | MinIO, image construite depuis les sources (ADR 0004). Le réseau garde la clé (`Network.imageKey`), l'URL publique vient de `MINIO_PUBLIC_URL`. | `docker/minio/`, `back/src/minio/` |
| Carte | Leaflet et tuiles OpenStreetMap, chargés seulement par la page `/carte` | `front/src/modules/network/views/` |
| Proxy | nginx : sert le front, relaie `/api/`, sert `/image/`, pose les en-têtes de sécurité | `nginx/default.conf` (prod), `nginx/dev.conf` |

## Faits utiles

- Le front lit l'adresse de l'API dans `VITE_API_BASE_URL` **à la construction** : changer la variable demande de reconstruire l'image.
- Le back valide chaque variable d'environnement au démarrage (`back/src/config/env.ts`). Une variable ajoutée va dans `env.ts`, `.env.example` et les deux fichiers compose.
- **E-mails** (`back/src/mail/`, ADR 0009) : envoi par SMTP (`SMTP_*`, `MAIL_SUBJECT_PREFIX`). Sans `SMTP_HOST`, rien ne part et le back écrit seulement qu'il n'a pas envoyé. Servent au mot de passe oublié, à la réponse à une candidature et au récapitulatif d'une commande gelée.
- **Tâches planifiées**, dans le processus du back (pas de service à part ; une seule instance du back) : le **gel de nuit** des commandes (tous les jours à 00 h 10, heure de Paris : une commande ouverte dont la date de gel est passée (avant aujourd'hui, heure de Paris) passe à l'état gelé ; un rattrapage a aussi lieu au démarrage du back, `delivery/freeze.service.ts`) et la **purge du journal** (au démarrage puis chaque jour : les lignes de plus de 12 mois sont supprimées, `journal/journal.service.ts`).
- Les migrations sont appliquées au démarrage du back (`prisma migrate deploy`). Aucune ne s'écrit en production.
- Une route du back est fermée par défaut : il faut `@Public()` pour l'ouvrir. Voir `securite.md`.
- Parité avec l'ancienne application : les routes et pages de parité sont derrière le drapeau `FEATURE_PARITE` / `VITE_FEATURE_PARITE` (éteint avant la version 1.0.0).
