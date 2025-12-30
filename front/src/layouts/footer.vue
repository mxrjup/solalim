<script setup lang="ts">
    import { RouterLink } from 'vue-router';
</script>

<template>
  <footer class="footer">
    <div class="left-footer-content">
        <p>&copy; 2025 Solalim. All rights reserved.</p>
    </div>
    <nav class="right-footer-content">
        <RouterLink to="/contact">Contact</RouterLink>
        <RouterLink to="/privacy">Privacy Policy</RouterLink>
    </nav>
  </footer>
</template>

<style scoped>
.footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1rem 2rem;
    background-color: var(--main-color);
    color: var(--color-4);
}

.left-footer-content a {
    margin-right: 1rem;
    color: var(--color-4);
    text-decoration: none;
}

.right-footer-content p {
    margin: 0;
    display: flex;
    align-items: center;
    flex-direction: column;
}
</style>