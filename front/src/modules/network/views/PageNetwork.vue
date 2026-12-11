<script setup lang="ts">
  import { onMounted } from 'vue'
  import { storeToRefs } from 'pinia'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import NetworkList from '../components/NetworkList.vue'
  import PageSelector from '../components/PageSelector.vue'
  import { PAGE_SIZE } from '../services/network.api'
  import { useNetworkStore } from '../store'

  const store = useNetworkStore()
  const { currentPage, networks } = storeToRefs(store)

  onMounted(() => store.fetchNetworks(currentPage.value))
</script>

<template>
  <div class="page-network">
    <h1>Liste des réseaux</h1>
    <CustomButton variant="white" to="/network/create">Créer un réseau</CustomButton>
    <NetworkList />
    <PageSelector
      class="pagination"
      :page="currentPage"
      :has-next="networks.length === PAGE_SIZE"
      @prev="store.fetchNetworks(currentPage - 1)"
      @next="store.fetchNetworks(currentPage + 1)"
    />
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
