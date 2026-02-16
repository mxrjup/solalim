<script setup lang="ts">
  import { storeToRefs } from 'pinia'
  import { useNetworkStore } from '../store'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import NetworkList from '../components/NetworkList.vue'
  import PageSelector from '../components/PageSelector.vue'

  const store = useNetworkStore()
  const { currentPage } = storeToRefs(store)

  // Fonctions pour changer de page
  async function nextPage() {
    await store.fetchNetworks(currentPage.value + 1)
  }

  async function prevPage() {
    if (currentPage.value > 1) {
      await store.fetchNetworks(currentPage.value - 1)
    }
  }
</script>

<template>
  <div class="page-network">
    <h1>Liste des Réseaux</h1>
    <RouterLink to="/network/create">
      <CustomButton variant="white">Créer un réseau</CustomButton>
    </RouterLink>
    <NetworkList />

    <PageSelector class="pagination" @prev="prevPage" @next="nextPage" />
  </div>
</template>

<style scoped>
  .page-network {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2vh;
  }

  .pagination {
    margin-top: 2vh;
  }
</style>
