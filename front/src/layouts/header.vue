<template>
    <header class="header">
        <div class="logo">
            <img src="/plante.png" alt="Solalim Logo" height="40" />
        </div>
        <nav class="nav-links">
            <RouterLink to="/">Accueil</RouterLink>
            <RouterLink to="/login">Connexion</RouterLink>
            <RouterLink to="/register">Inscription</RouterLink>
        </nav>
    </header>
</template>

<style scoped>
.header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1rem 2rem;
    background-color: var(--color-1);
}
.nav-links a {
    margin-left: 1.5rem;
    color: var(--color-4);
    text-decoration: none;
}
.logo img {
    height: 40px;
}
</style>