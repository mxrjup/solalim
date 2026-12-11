# ADR 0001 : une SPA Vite à la place du SSR maison

Date : 2026-12-11. Statut : accepté.

## Contexte

Le front avait un rendu serveur (SSR) écrit à la main : `server.js` (Express, compression, sirv, cors), `entry-server.ts` et `entry-client.ts`. En prod, un conteneur Node rendait les pages derrière nginx.

Ce SSR ne marchait pas pour les données :
- côté serveur, axios n'a pas d'URL de base : `axios.get('/api/…')` dans Node lève `ERR_INVALID_URL`, donc chaque `onServerPrefetch` échouait ;
- l'état Pinia n'était pas transmis au navigateur : le client refaisait tous les appels au montage ;
- `server.js` renvoyait la pile d'erreur au navigateur ;
- aucun test, et chaque composant devait rester compatible SSR (pas de `window` hors `onMounted`).

Les pages du MVP sont surtout derrière une connexion (commandes, réseaux). Le référencement compte peu, sauf pour l'accueil.

## Options

1. Réparer le SSR maison (URL de base serveur, sérialisation de l'état, gestion d'erreur). Coût : du code d'infra à écrire et à tester nous-mêmes.
2. Passer à Nuxt. Coût : un nouveau framework et une migration de tout le front, pour un besoin SEO faible.
3. Une SPA Vite : `vite build` produit des fichiers statiques, nginx les sert.

## Choix

Option 3. C'est le cas standard de Vue + Vite, sans code à nous. Un conteneur Node de moins en prod. Si l'accueil a besoin de SEO plus tard, on pourra pré-rendre cette seule page.

## Coût de la migration

- Supprimés : `server.js`, `entry-server.ts`, `entry-client.ts`, les `onServerPrefetch`, 5 dépendances (express, compression, sirv, cors, @vue/server-renderer).
- `front/dockerfile` construit les fichiers et les copie dans une image nginx. Le service `solalim` de `docker-compose.yml` disparaît.
- En dev, nginx envoie `/` au serveur Vite (port 5173, avec le HMR).
- L'URL de base de l'API vient de `VITE_API_BASE_URL` (lue au build).
