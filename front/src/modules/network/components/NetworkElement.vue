<script setup lang="ts">
  import type { NetworkResponseDto } from '../types/NetworkResponseDto'

  // On définit les props via le type TypeScript directement
  defineProps<{
    network: NetworkResponseDto
  }>()
</script>

<template>
  <div class="network">
    <img :src="network.imageUrl" alt="Logo du réseau" class="network-logo" />
    <h3>{{ network.name }}</h3>
    <div class="lieu">
      <p>{{ network.location }}</p>
    </div>
    <div class="description">
      <h4>Description</h4>
      <p>{{ network.description }}</p>
    </div>
    <div class="button">
      <button @click="$emit('view-details', network.id)">Voir les détails</button>
    </div>
  </div>
</template>

<style scoped>
  .network {
    background-color: var(--color-2);
    border-radius: 2vh;
    padding: 1vh;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .lieu {
    margin-top: 2vh;
    font-style: italic;
    color: #666;
  }

  .description {
    margin-top: 2vh;
    text-align: center;
  }

  .button {
    margin-top: 2vh;
  }
</style>
