<script setup lang="ts">
    import { RouterLink } from 'vue-router';
</script>

<template>
  <footer class="footer">
    <div class="left-footer-content">
        <p>&copy; 2025 Solalim. All rights reserved.</p>
    </div>
    <nav class="right-footer-content">
        <RouterLink to="/contact"><p>Contact</p></RouterLink>
        <RouterLink to="/privacy"><p>Privacy Policy</p></RouterLink>
    </nav>
  </footer>
</template>

<style scoped>
.footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1rem 2rem;
    background: linear-gradient(to right, var(--main-color), var(--color-1));
    color: var(--color-4);
}

.left-footer-content a {
    margin-right: 1rem;
    color: var(--color-4);
    text-decoration: none;
}

.right-footer-content {
    display: flex;
    gap: 1.5rem;
}

.right-footer-content p {
    margin: 0;
    margin-left: 1.5rem;
    color: var(--color-4);
    text-decoration: none;

}
</style>