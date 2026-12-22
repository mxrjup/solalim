<script setup lang="ts">
  import { storeToRefs } from 'pinia'
  import { useNetworkStore } from '../store'
  import NetworkElement from './NetworkElement.vue'

  const { networks, isLoading, error, search } = storeToRefs(useNetworkStore())
</script>

<template>
  <div class="network-list">
    <div v-if="isLoading">Chargement...</div>
    <div v-else-if="error" class="error" role="alert">{{ error }}</div>
    <p v-else-if="networks.length === 0">
      {{
        search.trim()
          ? 'Aucun réseau ne correspond à la recherche.'
          : 'Aucun réseau sur cette page.'
      }}
    </p>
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
    color: #c00000;
    font-weight: bold;
  }
</style>
