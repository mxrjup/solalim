# Audit RGAA 4.1 : premier passage (T51)

Date : 18 décembre 2026. Auteur : agent W. Issue : #144.
Ce document dit ce qu'un agent peut vérifier. L'audit à la main (T51b, #145) complète ce passage.

## Méthode
- Outil : axe-core 4.14.1, règles `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` et `best-practice`.
- Cible : le front construit (`npm run build`, puis `vite preview`), pas le serveur de développement.
  Le serveur de développement ajoute le bouton des Vue DevTools, qui fausse le résultat.
- Navigateur : Chromium par Playwright, fenêtre 1280 × 900.
- API simulée : Playwright répond à la place du back, avec des données d'essai réalistes.
- Revue du code : subagent `accessibility-tester` sur chaque PR qui touche une page.

## Pages contrôlées
| Page | Compte | Violations axe |
| --- | --- | --- |
| Accueil `/` | visiteur | 0 |
| Connexion `/connexion` | visiteur | 0 |
| Liste des réseaux `/network` | visiteur | 0 |
| Fiche d'un réseau `/network/1` | visiteur, admin national | 0 |
| Modifier un réseau `/network/1/edit` | admin national | 0 |
| Créer un réseau `/network/create` | admin national | 0 |
| Liste des comptes `/comptes` | admin national | 0 |
| Changer son mot de passe `/mot-de-passe` | admin national | 0 |
| Aide `/aide` | visiteur | 0 |
| Vie privée `/privacy` | visiteur | 0 |

Pas encore contrôlées par axe : carte `/carte` (PR #262) et création de compte `/comptes/nouveau` (PR #261).
Leurs PR ont eu une revue `accessibility-tester`. Le parcours national (T41, T42) n'existe pas encore.

## Non-conformités trouvées et corrigées dans cette PR
| Critère RGAA | Constat | Correction |
| --- | --- | --- |
| 9.1 (titres) | Liste des réseaux : le `h1` est suivi de `h3` (nom du réseau), sans `h2`. | `NetworkElement.vue` : `h2` et `h3`, même taille qu'avant. |
| 12.6 (zones de regroupement) | Deux `nav` sans nom : menu de l'en-tête et lien du pied de page. | `aria-label` « Menu principal » et « Pied de page ». |

## Non-conformités connues, non corrigées ici
| Critère RGAA | Constat | Suite |
| --- | --- | --- |
| 11.10 (contrôle de saisie) | `BaseForm` affiche l'erreur du back dans une alerte générale. Elle n'est pas liée au champ (exemple : « adresse e-mail déjà utilisée »). | Composant partagé : à traiter dans T51c (#146). |
| 9.1 (titres) | `BaseForm` : le titre du formulaire est un `<p>`. | T51c (#146). |
| 7.3 (focus géré par le script) | `PageSelector` : à la dernière page, « Suivant » devient inactif et le focus se perd. | T51c (#146). |

Aucune de ces trois non-conformités ne bloque l'usage : le message reste lu (rôle `alert`) et la page reste utilisable au clavier.

## Ce qu'un agent vérifie bien
- Champs sans étiquette (11.1), boutons et liens sans nom (6.1, 11.9 en partie).
- Images sans alternative (1.1), attributs ARIA interdits ou faux (7.1 en partie).
- Ordre des titres (9.1), zones et repères (12.6), langue de la page (8.3).
- Contraste des textes simples (3.2), hors textes sur image ou dégradé.
- Tests unitaires : messages de statut avec les rôles `status` et `alert` (7.5), focus après une action (7.3 en partie).

## Critères qui demandent un humain (pour T51b, #145)
- 1.3 : l'alternative d'une image dit-elle la bonne chose ?
- 3.2 : contraste réel des textes sur image, des états survolés et du focus.
- 7.1 et 7.5 : lecture avec un lecteur d'écran (NVDA ou VoiceOver) : messages, listes de résultats, carte.
- 7.3 : tout est-il utilisable au clavier seul (menu mobile, recherche de commune, choix de réseau) ?
- 10.4 et 10.11 : zoom à 200 % et largeur de 320 px sans perte de contenu.
- 10.7 : focus visible sur chaque élément.
- 11.10 et 11.11 : erreurs de saisie claires, avec une aide pour corriger.
- 12.8 et 12.9 : ordre de tabulation logique, pas de piège au clavier (carte Leaflet).
- 13.3 : documents à télécharger (aucun aujourd'hui).

## Refaire ce contrôle
1. `cd front && npm run build && npx vite preview --port 5198`.
2. Pour chaque page, ouvrir la page avec Playwright, injecter `axe.min.js`, lancer `axe.run()`.
3. Garder la liste des pages ci-dessus. Ajouter la carte, la création de compte et le parcours national dès leur fusion.
