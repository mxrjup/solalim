<script setup lang="ts">
</script>

<template>
  <nav>
    <RouterLink to="/">Accueil</RouterLink> |
    <RouterLink to="/about">À propos</RouterLink>
  </nav>
  <RouterView />
</template>

<style scoped>
nav {
  padding: 1rem;
}
</style>