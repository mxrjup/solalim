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
| Back | NestJS 12 (ESM), Prisma 7, `class-validator` | `back/src/` : un dossier par module (`auth`, `user`, `network`, `communes`, `journal`, `minio`, `health`, `config`, `seed`) |
| Base | PostgreSQL 18 | `back/prisma/` (schéma et migrations) |
| Images | MinIO, image construite depuis les sources (ADR 0004). Le réseau garde la clé (`Network.imageKey`), l'URL publique vient de `MINIO_PUBLIC_URL`. | `docker/minio/`, `back/src/minio/` |
| Carte | Leaflet et tuiles OpenStreetMap, chargés seulement par la page `/carte` | `front/src/modules/network/views/` |
| Proxy | nginx : sert le front, relaie `/api/`, sert `/image/`, pose les en-têtes de sécurité | `nginx/default.conf` (prod), `nginx/dev.conf` |

## Faits utiles

- Le front lit l'adresse de l'API dans `VITE_API_BASE_URL` **à la construction** : changer la variable demande de reconstruire l'image.
- Le back valide chaque variable d'environnement au démarrage (`back/src/config/env.ts`). Une variable ajoutée va dans `env.ts`, `.env.example` et les deux fichiers compose.
- Les migrations sont appliquées au démarrage du back (`prisma migrate deploy`). Aucune ne s'écrit en production.
- Une route du back est fermée par défaut : il faut `@Public()` pour l'ouvrir. Voir `securite.md`.
- Parité avec l'ancienne application : les routes et pages de parité sont derrière le drapeau `FEATURE_PARITE` / `VITE_FEATURE_PARITE` (éteint avant la version 1.0.0).
