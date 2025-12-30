<template>
  <footer class="footer">
    <div class="right-footer-content">
        <p>&copy; 2025 Solalim. All rights reserved.</p>
    </div>
    <div class="left-footer-content">
        <a href="/contact">Contact</a>
        <a href="/privacy">Privacy Policy</a>
    </div>
  </footer>
</template>

<style scoped>
.footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1rem 2rem;
    background-color: var(--color-1);
    color: white;
}

.left-footer-content a {
    margin-right: 1rem;
    color: white;
    text-decoration: none;
}

.right-footer-content p {
    margin: 0;
}
</style>