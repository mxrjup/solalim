<script setup lang="ts">
    import RouterButton from '@/router/RouterButton.vue';
</script>

<template>
    <header class="header">
        <div class="logo">
            <img src="/plante.png" alt="Solalim Logo" height="40" />
            <p><strong>Solalim</strong></p>
        </div>
        <nav class="nav-links">
            <RouterButton to="/" img="/home.png">Accueil</RouterButton>
            <RouterButton to="/map-network" img="/map.png">Carte des Réseaux</RouterButton>
            <RouterButton to="/found-network" img="/network.png">Réseaux</RouterButton>
            <RouterButton to="/login" img="/login.png">Connexion</RouterButton>
            <RouterButton to="/register" img="/register.png">Inscription</RouterButton>
        </nav>
    </header>
</template>

<style scoped>
.header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1rem 2rem;
    background-color: white;
}
.logo {
    display: flex;
    align-items: center;
    gap: 0.5rem;
}

.nav-links{
    flex :1;
    display: flex;
    align-items: center;
    flex-direction: row;
    justify-content: flex-end;
}
.logo img {
    height: 40px;
}
</style>