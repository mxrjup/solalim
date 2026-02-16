<script setup lang="ts">
  import { onMounted, onServerPrefetch } from 'vue'
  import { storeToRefs } from 'pinia'
  import { useNetworkStore } from '../store'
  import NetworkElement from './NetworkElement.vue'

  const store = useNetworkStore()
  const { networks, isLoading, error, currentPage } = storeToRefs(store)

  const loadPage = async (page: number) => {
    await store.fetchNetworks(page)
  }

  // SSR: appelé pendant le rendu serveur (si le composant est rendu)
  onServerPrefetch(async () => {
    await loadPage(currentPage.value)
  })

  // Client: fallback (utile si navigation client-only / hydration)
  onMounted(async () => {
    await loadPage(currentPage.value)
  })
</script>

<template>
  <div class="network-list">
    <h2>Liste des réseaux</h2>

    <div v-if="isLoading">Chargement...</div>
    <div v-else-if="error" class="error">{{ error }}</div>

    <ul v-else>
      <li v-for="network in networks" :key="network.id">
        <NetworkElement class="network-element" :network="network"></NetworkElement>
      </li>
    </ul>
  </div>
</template>

<style scoped>
  .network-list {
    display: block;
  }

  .network-element {
    margin-bottom: 2vh;
    width: 100%;
    max-width: 400px;
  }

  ul {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
    align-items: flex-start;
    justify-content: flex-start;
  }

  .error {
    color: red;
    font-weight: bold;
  }
</style>
