<script setup lang="ts">
  import { RouterLink } from 'vue-router'
</script>

<template>
  <footer class="footer">
    <div class="left-footer-content">
      <p>&copy; 2025 Solalim - Tous droits réservés.</p>
    </div>
    <nav class="right-footer-content">
      <RouterLink to="/contact"><p>Contact</p></RouterLink>
      <RouterLink to="/privacy"><p>Politique de Confidentialité</p></RouterLink>
    </nav>
  </footer>
</template>

<style scoped>
  .footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1rem 2rem;
    background: var(--color-primary);
    color: var(--color-text-inverse);
  }

  .right-footer-content {
    display: flex;
    gap: 1.5rem;
  }

  .right-footer-content p {
    margin: 0;
    margin-left: 1.5rem;
    color: var(--color-text-inverse);
    text-decoration: none;
  }

  a {
    color: var(--color-text-inverse);
    text-decoration: none;
  }

  a:hover {
    text-decoration: underline;
  }
</style>
