<template>
  <div class="content">
    <h1>Accès refusé</h1>
    <p>Votre compte n'a pas le droit d'ouvrir cette page.</p>
    <p>
      Si vous pensez que c'est une erreur, demandez à un administrateur de votre région. Vous pouvez
      aussi lire l'<RouterLink to="/aide#roles">aide sur les rôles</RouterLink>.
    </p>
    <p><RouterLink to="/">Aller à l'accueil</RouterLink></p>
  </div>
</template>

<style scoped>
  .content {
    max-width: 48rem;
    margin: 0 auto;
  }
  a {
    color: var(--color-primary);
    text-decoration: underline;
  }
</style>
