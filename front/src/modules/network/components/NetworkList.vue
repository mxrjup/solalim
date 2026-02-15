<script setup lang="ts">
  import { onMounted, onServerPrefetch } from 'vue'
  import { storeToRefs } from 'pinia'
  import { useNetworkStore } from '../store'
  import NetworkElement from './NetworkElement.vue'

  const store = useNetworkStore()
  const { networks, isLoading, error } = storeToRefs(store)

  const loadPage = async (page: number) => {
    await store.fetchNetworks(page)
  }

  // SSR: appelé pendant le rendu serveur (si le composant est rendu)
  onServerPrefetch(async () => {
    if (networks.value.length === 0) {
      await loadPage(1)
    }
  })

  // Client: fallback (utile si navigation client-only / hydration)
  onMounted(async () => {
    if (networks.value.length === 0) {
      await loadPage(1)
    }
  })
</script>

<template>
  <div class="network-list">
    <h2>Liste des réseaux</h2>

    <div v-if="isLoading">Chargement...</div>
    <div v-else-if="error" class="error">{{ error }}</div>

    <ul v-else>
      <li v-for="network in networks" :key="network.id">
        <NetworkElement :network="network"></NetworkElement>
      </li>
    </ul>

    <button @click="loadPage(1)">Recharger</button>
  </div>
</template>

<style scoped></style>
