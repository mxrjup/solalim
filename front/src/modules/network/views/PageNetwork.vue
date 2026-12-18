<script setup lang="ts">
  import { onMounted } from 'vue'
  import { storeToRefs } from 'pinia'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import NetworkList from '../components/NetworkList.vue'
  import PageSelector from '../components/PageSelector.vue'
  import { useNetworkStore } from '../store'
  import { useAuthStore } from '@/modules/auth/store'
  import { can } from '@/modules/auth/permissions'

  const store = useNetworkStore()
  const { currentPage, hasNextPage } = storeToRefs(store)
  const auth = useAuthStore()

  onMounted(() => store.fetchNetworks(currentPage.value))
</script>

<template>
  <div class="page-network">
    <h1>Liste des réseaux</h1>
    <CustomButton v-if="can(auth.user, 'createNetwork')" variant="white" to="/network/create"
      >Créer un réseau</CustomButton
    >
    <NetworkList />
    <PageSelector
      class="pagination"
      :page="currentPage"
      :has-next="hasNextPage"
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
