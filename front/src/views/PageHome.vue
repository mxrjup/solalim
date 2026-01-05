<script setup lang="ts"></script>

<template>
  <h1>Circuit court Civam</h1>
  <div class="home">
    <div class="text">
      <h2>Bienvenue !</h2>
      <div class="description">
        <p>
          Sur le site de commande dédié aux groupements d'achats citoyens. Historiquement, il est
          issu d'une volonté de l'association Caracole de bénéficier d'un outil en Open Source qui
          facilite les démarches citoyennes autour de l'alimentation durable, la création de liens
          sociaux et l'essaimage des initiatives citoyennes.
        </p>
        <p>
          Le site vous permet d'organiser vos commandes pour les groupements d'achats citoyens mais
          aussi de commander vos produits préférés en tant qu'acheteurs.
        </p>
        <p>
          On espère que vous y serez confortablement installés ! Cliquez sur « s'inscrire » pour la
          suite.
        </p>
      </div>
    </div>
    <img src="../assets/basket.jpg" alt="Illustration de panier" class="basket-img" />
  </div>
</template>

<style scoped>
  h1 {
    color: var(--main-color);
    text-align: center;
    margin-top: 2rem;
  }
  .home {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 2rem;
    gap: 2rem;
    box-shadow: 0px 4px 8px rgba(0, 0, 0, 0.2);
    background-color: white;
    border-radius: 2rem;
  }

  .text {
    flex: 1;
  }

  .basket-img {
    width: 45%;
    border-radius: 8px;
    box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
  }

  p {
    font-size: 1.2rem;
    line-height: 1.6;
    color: var(--color-4);
  }

  @media (max-width: 768px) {
    .home {
      flex-direction: column;
    }

    .basket-img {
      width: 100%;
    }
  }
</style>
