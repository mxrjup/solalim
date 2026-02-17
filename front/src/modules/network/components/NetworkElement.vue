<script setup lang="ts">
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import type { NetworkResponseDto } from '../types/NetworkResponseDto'

  defineProps<{
    network: NetworkResponseDto
  }>()
</script>

<template>
  <div class="network">
    <img :src="network.imageUrl" alt="Logo du réseau" class="network-logo" />
    <h3>{{ network.name }}</h3>
    <div class="lieu">
      <p v-if="!network.location" class="empty-information">Lieu inconnu</p>
      <p v-else>{{ network.location }}</p>
    </div>
    <div class="description">
      <h4>Description</h4>
      <p v-if="!network.description" class="empty-information">Aucune description disponible</p>
      <p v-else>{{ network.description }}</p>
    </div>
    <div class="button">
      <RouterLink :to="`/network/${network.id}`">
        <CustomButton variant="green">Voir les détails</CustomButton>
      </RouterLink>
    </div>
  </div>
</template>

<style scoped>
  .network {
    background-color: var(--color-1);
    border-radius: 2vh;
    padding: 1vh;
    display: flex;
    flex-direction: column;
    align-items: center;
    box-shadow: 0 0.3vh 1.5vh rgba(0, 0, 0, 0.5);
  }

  img.network-logo {
    width: 100%;
    height: 100%;
    object-fit: contain;
    margin-bottom: 1vh;
  }

  .lieu {
    margin-top: 0.5vh;
    font-style: italic;
    color: #666;
  }

  .description {
    margin-top: 0.5vh;
    text-align: center;
  }

  .description p {
    display: -webkit-box;
    -webkit-line-clamp: 5; /* Display only 5 lines */
    -webkit-box-orient: vertical;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .button {
    margin-top: 0.5vh;
  }

  .empty-information {
    color: var(--color-6);
    font-style: italic;
  }
</style>
