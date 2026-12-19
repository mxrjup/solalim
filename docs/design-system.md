# Design system Solalim

Ce document décrit les couleurs, les logos, les polices et les règles d'interface de Solalim.
Le but : une interface simple, lisible par tous, y compris les personnes âgées, malvoyantes ou daltoniennes.

- Fichier des valeurs : `front/src/assets/tokens.css`
- Anciens noms (`--color-1` … `--color-9`) : `front/src/assets/variable.css`. Ils restent pour ne rien casser. Le nouveau code utilise les noms de `tokens.css`.
- Niveau visé : WCAG 2.2 AA (équivalent RGAA 4.1).
- Source de la marque : <https://solalim.civam-occitanie.fr/>, lu le 11/12/2026 (fichier CSS `/static/css/style.css` et styles calculés dans le navigateur).

## 1. Couleurs

### 1.1 Couleurs trouvées sur le site

| Couleur              | Où sur le site                                                          | Sur blanc   | Avec `#222222` | Verdict                                                                     |
| -------------------- | ----------------------------------------------------------------------- | ----------- | -------------- | --------------------------------------------------------------------------- |
| `#84B818` vert       | liens, menu actif, boutons « Connexion » et « Rejoindre » (texte blanc) | 2,37        | 6,71           | Échoue en texte et avec texte blanc → foncé                                 |
| `#733A00` brun       | pied de page, survol des boutons, bordures                              | 9,00        | 1,77           | Passe tel quel                                                              |
| `#ED5C01` orange     | pastilles de prix (texte blanc)                                         | 3,42        | 4,65           | Échoue avec texte blanc → foncé                                             |
| `#222222`            | texte courant (`body`)                                                  | 15,91       | —              | Passe                                                                       |
| `#000000`            | titres h1 à h6                                                          | 21,00       | 1,32           | Passe                                                                       |
| `#CCCCCC`            | texte du pied de page (sur brun)                                        | 1,61        | 9,91           | Passe sur brun (5,60)                                                       |
| `#AAAAAA`            | bouton secondaire                                                       | 2,32        | 6,85           | Échoue → foncé                                                              |
| `#E1E1E1`            | traits, bordures de tableau                                             | 1,31        | 12,17          | Décor seulement                                                             |
| `#F1F1F1`, `#EEEEEE` | fonds gris clairs                                                       | 1,13 / 1,16 | 14,09 / 13,71  | Fond seulement                                                              |
| rouge                | —                                                                       | —           | —              | **[non trouvé]** sur le site. Repris de l'app actuelle (`#FF2B2B`)          |
| bleu (info)          | —                                                                       | —           | —              | **[non trouvé]** sur le site et dans l'app. « Info » utilise un gris neutre |

### 1.2 Palette Solalim (tokens)

Seuils : texte normal 4,5:1. Grand texte (24 px, ou 18,7 px en gras) et éléments d'interface 3:1.
« Avec `#222` » = contraste avec la couleur de texte la plus foncée.

| Token                   | Hex       | Rôle                                   | Origine → ajusté            | Sur blanc | Avec `#222` | Paires utilisées (ratio)                                                                 |
| ----------------------- | --------- | -------------------------------------- | --------------------------- | --------- | ----------- | ---------------------------------------------------------------------------------------- |
| `--color-primary`       | `#4F7100` | boutons principaux, liens              | `#84B818` → `#4F7100`       | 5,68      | 2,80        | texte blanc dessus 5,68 · sur `--color-surface-alt` 5,03 · sur `--color-primary-bg` 5,27 |
| `--color-primary-hover` | `#733A00` | survol des boutons principaux          | `#733A00` (inchangé)        | 9,00      | 1,77        | texte blanc dessus 9,00                                                                  |
| `--color-primary-bg`    | `#ECFCD8` | fond léger vert, succès                | teinte du vert, éclaircie   | 1,08      | 14,76       | `#222` dessus 14,76 · `--color-primary` dessus 5,27 · brun dessus 8,35                   |
| `--color-secondary`     | `#733A00` | titres de section, bordures fortes     | `#733A00` (inchangé)        | 9,00      | 1,77        | sur blanc 9,00 · sur `--color-surface-alt` 7,97                                          |
| `--color-text`          | `#222222` | texte courant                          | `#222222` (inchangé)        | 15,91     | 1,00        | sur blanc 15,91 · sur `--color-surface-alt` 14,09                                        |
| `--color-text-muted`    | `#6E6E6E` | texte secondaire (dates, aides)        | `#AAAAAA` → `#6E6E6E`       | 5,10      | 3,12        | sur blanc 5,10 · sur `--color-surface-alt` 4,51                                          |
| `--color-text-inverse`  | `#FFFFFF` | texte sur fond foncé                   | —                           | —         | 15,91       | voir primary, secondary, error                                                           |
| `--color-surface`       | `#FFFFFF` | fond des pages et cartes               | site : fond blanc           | —         | 15,91       | —                                                                                        |
| `--color-surface-alt`   | `#F1F1F1` | fond de zone, encadré info             | `#F1F1F1` (inchangé)        | 1,13      | 14,09       | —                                                                                        |
| `--color-border`        | `#8B8B8B` | bordure des champs et contrôles        | `#AAAAAA` → `#8B8B8B`       | 3,41      | 4,67        | sur blanc 3,41 · sur `--color-surface-alt` 3,02                                          |
| `--color-focus`         | `#733A00` | contour de focus clavier               | `#733A00` (inchangé)        | 9,00      | 1,77        | sur blanc 9,00 · sur `--color-primary-bg` 8,35                                           |
| `--color-success`       | `#4F7100` | message de réussite                    | = `--color-primary`         | 5,68      | 2,80        | sur `--color-success-bg` 5,27                                                            |
| `--color-success-bg`    | `#ECFCD8` | fond du message de réussite            | = `--color-primary-bg`      | 1,08      | 14,76       | `#222` dessus 14,76                                                                      |
| `--color-warning`       | `#802E01` | message d'alerte                       | `#ED5C01` → `#802E01`       | 9,09      | 1,75        | sur `--color-warning-bg` 8,29                                                            |
| `--color-warning-bg`    | `#FEF2EE` | fond du message d'alerte               | teinte de l'orange          | 1,10      | 14,51       | `#222` dessus 14,51                                                                      |
| `--color-error`         | `#DD0115` | message d'erreur, bouton « supprimer » | `#FF2B2B` (app) → `#DD0115` | 5,13      | 3,10        | sur `--color-error-bg` 4,70 · texte blanc dessus 5,13                                    |
| `--color-error-bg`      | `#FFF2F0` | fond du message d'erreur               | teinte du rouge             | 1,09      | 14,55       | `#222` dessus 14,55                                                                      |
| `--color-info`          | `#222222` | message d'information                  | [non trouvé] → gris neutre  | 15,91     | 1,00        | sur `--color-info-bg` 14,09                                                              |
| `--color-info-bg`       | `#F1F1F1` | fond du message d'information          | = `--color-surface-alt`     | 1,13      | 14,09       | `#222` dessus 14,09                                                                      |

Toutes les paires de la colonne « Paires utilisées » passent AA. Une couleur foncée avec `#222` échoue : c'est normal, on ne met jamais du texte `#222` sur une couleur foncée.

**Pourquoi l'orange est si foncé.** À 4,5:1 (`#BE4801`), l'orange et le rouge se confondent pour les personnes deutéranopes (écart 1,3). En le fonçant jusqu'à `#802E01`, il reste distinct du rouge par sa luminosité.

### 1.3 Daltonisme

Simulation Machado 2009 (sévérité 1). Écart mesuré en ΔE OKLab ×100 avec la couleur d'état la plus proche.
Cible ≥ 8. Entre 6 et 8 : accepté **seulement** avec une icône et un texte.

| État             | Normal | Protanopie   | Deutéranopie | Tritanopie |
| ---------------- | ------ | ------------ | ------------ | ---------- |
| succès `#4F7100` | 19,3   | 8,3          | 7,9 (erreur) | 19,9       |
| alerte `#802E01` | 18,8   | 7,9 (erreur) | 8,3          | 19,9       |
| erreur `#DD0115` | 18,8   | 7,9 (alerte) | 7,9 (succès) | 21,1       |
| info `#222222`   | 20,5   | 13,0         | 19,5         | 22,8       |

Résultat : les 4 états restent distincts, mais succès, alerte et erreur sont juste sous la cible 8 pour les daltoniens rouge-vert.
**Règle : un message d'état a toujours une icône et un mot (« Erreur », « Attention », « C'est fait », « Info »).**
Les fonds légers (`-bg`) se ressemblent tous pour tout le monde (écart < 1). Ils ne portent jamais le sens seuls.

Vert principal et brun (bouton et survol) : écart 14,5 / 8,6 / 16,7 (protan / deutan / tritan).

## 2. Logos

Fichiers dans `front/src/assets/brand/`. Pas de version SVG sur le site : PNG d'origine converti en WebP (qualité 90, même taille) pour le poids des pages (RGESN 5.1).

| Fichier                   | Contenu                                               | Taille    | Source                                                                          | Usage                                                              |
| ------------------------- | ----------------------------------------------------- | --------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `civam.webp`              | Logo « Réseau CIVAM – Campagnes vivantes »            | 135 × 160 | <https://solalim.civam-occitanie.fr/static/images/favicon.png>                  | Icône d'onglet. Petit logo CIVAM (pied de page, page « À propos ») |
| `region-occitanie.webp`   | Logo Région Occitanie (partenaire)                    | 100 × 100 | <https://solalim.civam-occitanie.fr/static/images/logos/region-occitanie.png>   | Pied de page, bloc « Partenaires » seulement                       |
| `toulouse-metropole.webp` | Logo Toulouse Métropole (partenaire)                  | 366 × 100 | <https://solalim.civam-occitanie.fr/static/images/logos/toulouse-metropole.png> | Pied de page, bloc « Partenaires » seulement                       |
| `banque-populaire.webp`   | Logo Fondation Banque Populaire Occitane (partenaire) | 249 × 100 | <https://solalim.civam-occitanie.fr/static/images/logos/banque-populaire.png>   | Pied de page, bloc « Partenaires » seulement                       |
| logo Solalim (en-tête)    | —                                                     | —         | **[non trouvé]** : le site n'a pas de logo dans l'en-tête                       | Demander un logo au CIVAM                                          |

Règles :

- Chaque logo a un `alt` : nom de l'organisme (ex. `alt="Région Occitanie"`). Logo dans un lien : `alt` = destination (ex. `alt="Site de la Région Occitanie"`).
- Ne pas déformer, recolorer ni rogner un logo partenaire.
- Les logos de réseaux (Castacroute, Gaspacho…) viennent des données (`/media/`). Ce ne sont pas des logos de marque.

## 3. Typographie

| Élément       | Site actuel                                         | Solalim                                                    |
| ------------- | --------------------------------------------------- | ---------------------------------------------------------- |
| Texte courant | Roboto 300 (léger), Google Fonts                    | `--font-family-base` : Verdana, Geneva, Tahoma, sans-serif |
| Titres        | Oswald (fichier `/static/font/oswald-regular.woff`) | Même police que le texte, en gras                          |

Pourquoi : Roboto 300 est trop fin pour une lecture facile. Oswald est étroite et se lit mal en petit. Verdana est déjà dans l'app, très lisible, sans téléchargement ni appel à Google (RGPD).

| Token              | Taille | Usage                           |
| ------------------ | ------ | ------------------------------- |
| `--font-size-sm`   | 14 px  | mentions, aides. Minimum absolu |
| `--font-size-base` | 16 px  | texte courant, champs, boutons  |
| `--font-size-md`   | 18 px  | texte d'introduction            |
| `--font-size-lg`   | 20 px  | titre h3                        |
| `--font-size-xl`   | 24 px  | titre h2                        |
| `--font-size-2xl`  | 32 px  | titre h1                        |

- Interligne : `--line-height-base` 1,5 pour le texte, `--line-height-heading` 1,25 pour les titres.
- Graisses : `--font-weight-normal` 400 et `--font-weight-bold` 700. Jamais de 300.
- Tailles en `rem` : le texte grandit avec le zoom du navigateur.

## 4. Espaces, formes, focus

- Espaces : `--space-1` (4 px) à `--space-12` (48 px), par pas de 4 px.
- Arrondis : `--radius-sm` 4 px, `--radius-md` 8 px, `--radius-lg` 16 px.
- Focus : `outline: var(--focus-ring); outline-offset: var(--focus-ring-offset);` (3 px brun, à 2 px de l'élément). Sur fond brun ou vert foncé, utiliser `--color-text-inverse` comme couleur de contour.
- Zone cliquable : au moins `--target-min-size` (44 × 44 px) pour chaque bouton, lien isolé, case à cocher.

## 5. Règles pour des utilisateurs non techniques

1. **Une action par bouton.** Un bouton fait une seule chose.
2. **Un verbe sur chaque bouton.** « Commander », « Enregistrer », « Supprimer le produit ». Pas « OK » ni « Valider ».
3. **Des mots simples.** « Votre commande » et pas « Panier transactionnel ». Phrases courtes.
4. **Icône + texte.** Une icône seule n'est pas comprise par tous. Toujours un mot à côté.
5. **Jamais la couleur seule.** Un état (erreur, réussite, stock vide) a une icône et un mot. Un lien dans un texte est souligné.
6. **Focus visible.** On voit toujours où l'on est au clavier. Ne jamais mettre `outline: none` sans remplacement.
7. **Messages d'erreur utiles.** Dire ce qui ne va pas et comment corriger, près du champ. Ex. : « Le numéro de téléphone doit avoir 10 chiffres. Exemple : 06 12 34 56 78 ».
8. **Chaque champ a un `label` visible.** Le texte d'exemple (`placeholder`) ne remplace pas le label.
9. **Grandes cibles.** 44 × 44 px minimum, avec de l'espace entre deux boutons.
10. **Action dangereuse = confirmation.** Supprimer demande une confirmation, avec le nom de l'élément.

## 6. À faire / à ne pas faire

| À faire                                       | À ne pas faire                                   |
| --------------------------------------------- | ------------------------------------------------ |
| Utiliser `var(--color-primary)`               | Écrire `#84B818` ou `#4F7100` en dur             |
| Texte blanc sur vert `--color-primary`        | Texte noir ou `#222` sur vert `--color-primary`  |
| « Erreur : » + icône + texte rouge            | Bordure rouge seule                              |
| Bouton « Enregistrer la commande »            | Bouton « OK »                                    |
| Texte en 16 px minimum                        | Texte en 12 px ou en gras léger (300)            |
| `--color-text-muted` pour un texte secondaire | `#AAA`, `#CCC` ou `#999` pour du texte sur blanc |
| Souligner les liens dans un paragraphe        | Distinguer un lien par sa couleur seule          |
| Un seul bouton principal par écran            | Trois boutons verts côte à côte                  |

## 7. Points connus (pour la migration des composants)

Tous les anciens noms (`--color-1` … `--color-9`, `--main-color`) pointent vers les tokens. Seuls `CustomButton` (variantes verte et rouge) et `AppFooter` ont changé : texte blanc (`--color-text-inverse`), et fond vert uni pour le pied de page (le dégradé vers le vert clair ne permettait pas un texte lisible partout).

| Composant            | Paire                      | Avant                                                 | Après                      |
| -------------------- | -------------------------- | ----------------------------------------------------- | -------------------------- |
| `CustomButton` vert  | texte sur `--color-2`      | noir sur `#2F8617` : 4,54                             | blanc sur `#4F7100` : 5,68 |
| `CustomButton` rouge | texte sur `--color-9`      | noir sur `#FF2B2B` : 5,63                             | blanc sur `#DD0115` : 5,13 |
| `CustomButton` blanc | `--color-2` sur blanc      | 4,62                                                  | 5,68                       |
| `AppFooter`          | texte et liens sur le fond | noir sur dégradé `#2F8617` → `#90E472` : 4,54 au pire | blanc sur `#4F7100` : 5,68 |
| `BaseForm` bouton    | blanc sur `--color-2`      | 4,62                                                  | 5,68                       |
| `NetworkElement`     | `--color-6` sur blanc      | 3,08                                                  | 5,13                       |

Fait (T31, #122) :

- `PageHome` : le titre h1 utilise `--color-2` (`#4F7100`) sur blanc : 5,68. Lisible.
- `RouterButton` (menu) : texte `--color-text` sur `--color-primary-bg` (14,76). Survol : fond blanc et texte souligné. Page active : texte en gras et barre foncée sous le bouton (`aria-current="page"` posé par le routeur). L'état ne dépend jamais de la couleur seule. Focus : contour `--color-focus` de 3 px.
- Menu mobile replié : `visibility: hidden`, ses liens sortent de l'ordre de tabulation. Le bouton du menu a `aria-controls`.
- Logos de la section 2 branchés : bloc « Partenaires » du pied de page (CIVAM, Région Occitanie, Toulouse Métropole, Fondation Banque Populaire Occitane), 48 px de haut, sur une tuile blanche, `loading="lazy"`, largeur et hauteur fixées.
- Couleurs en dur retirées de `AppHeader` et `RouterButton`.

Reste à faire :

- Couleurs en dur à remplacer : `#ccc`, `#f9f9f9` (BaseForm, ElementForm), `#666` (NetworkElement, PageNetworkDetail), `#222` (PageNetworkDetail), `black` / `white` (PageSelector…), `red` (BaseForm).
- Logo Solalim de l'en-tête : toujours `plante.webp`, en attente d'un logo du CIVAM.
