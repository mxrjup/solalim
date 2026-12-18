<script setup lang="ts">
  import { onMounted } from 'vue'
  import { storeToRefs } from 'pinia'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import NetworkList from '../components/NetworkList.vue'
  import PageSelector from '../components/PageSelector.vue'
  import { useNetworkStore } from '../store'
  import { useAuthStore } from '@/modules/auth/store'
  import { can } from '@/modules/auth/permissions'
  import { REGIONS } from '../regions'

  const store = useNetworkStore()
  const { currentPage, hasNextPage, region, total, isLoading } = storeToRefs(store)
  const auth = useAuthStore()

  onMounted(() => store.fetchNetworks(currentPage.value))
</script>

<template>
  <div class="page-network">
    <h1>Liste des réseaux</h1>
    <CustomButton v-if="can(auth.user, 'createNetwork')" variant="white" to="/network/create"
      >Créer un réseau</CustomButton
    >
    <div class="filter">
      <label for="region-filter">Région</label>
      <select id="region-filter" v-model="region" @change="store.fetchNetworks(1)">
        <option value="">Toutes les régions</option>
        <option v-for="r in REGIONS" :key="r.code" :value="r.code">{{ r.name }}</option>
      </select>
    </div>
    <!-- Reads out the new count when the region changes (RGAA 7.5). -->
    <p role="status" class="count">
      {{ isLoading ? '' : `${total} réseau${total > 1 ? 'x' : ''}` }}
    </p>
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

  .filter {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .filter label {
    font-weight: bold;
  }

  .filter select {
    padding: 0.4rem;
    font-size: 1rem;
    border-radius: 8px;
  }

  .count {
    margin: 0;
  }

  .pagination {
    margin-top: 2vh;
  }
</style>
