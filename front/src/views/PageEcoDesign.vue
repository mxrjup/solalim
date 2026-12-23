<template>
  <div class="content">
    <h1>Déclaration d'écoconception</h1>
    <p>
      Solalim suit le référentiel général d'écoconception de services numériques (RGESN 2024). Le
      but : un site léger, qui marche sur un vieux téléphone et une connexion lente.
    </p>

    <h2>Évaluation</h2>
    <dl>
      <dt>Date</dt>
      <dd>23 décembre 2026</dd>
      <dt>Pages évaluées</dt>
      <dd>Accueil, Réseaux, Fiche réseau, Carte, Connexion, Aide, Comptes</dd>
      <dt>Score NumÉcoDiag</dt>
      <dd>60 % des critères applicables (ancienne application : 32 %)</dd>
      <dt>Prochaine évaluation</dt>
      <dd>Février 2027</dd>
    </dl>

    <h2>Nos engagements</h2>
    <ul>
      <li>
        250 Ko compressés et 30 requêtes au plus par page (hors fond de carte), vérifiés par un test
        automatique à chaque changement.
      </li>
      <li>Aucune police téléchargée, aucune bibliothèque d'interface.</li>
      <li>Le code de chaque page est chargé seulement quand la page s'ouvre.</li>
      <li>
        Le fond de carte (OpenStreetMap) se charge seulement quand vous cliquez sur « Afficher la
        carte ».
      </li>
      <li>
        Images au format WebP, à la taille affichée. Les logos se chargent quand ils s'affichent.
      </li>
      <li>Aucun outil de mesure d'audience, aucune publicité.</li>
    </ul>

    <h2>Matériel visé</h2>
    <ul>
      <li>Un ordinateur de 5 ans ou plus, avec un navigateur à jour.</li>
      <li>Un téléphone Android de 5 ans ou plus, écran de 320 px de large au moins.</li>
      <li>Une connexion lente (3G).</li>
    </ul>
  </div>
</template>

<style scoped>
  .content {
    max-width: 50rem;
    margin: 0 auto;
    padding: var(--space-4);
  }

  dt {
    font-weight: bold;
  }

  dd {
    margin: 0 0 var(--space-2);
  }
</style>
