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
  import { parityEnabled } from '@/config/features'

  const store = useNetworkStore()
  const { currentPage, hasNextPage, region, search, total, isLoading } = storeToRefs(store)
  const auth = useAuthStore()

  onMounted(() => store.fetchNetworks(currentPage.value))
</script>

<template>
  <div class="page-network">
    <h1>Liste des réseaux</h1>
    <CustomButton v-if="can(auth.user, 'createNetwork')" variant="white" to="/network/create"
      >Créer un réseau</CustomButton
    >
    <CustomButton
      v-if="parityEnabled && can(auth.user, 'answerCandidacies')"
      variant="white"
      to="/candidatures"
      >Candidatures en attente</CustomButton
    >
    <form
      v-if="parityEnabled"
      role="search"
      class="filter"
      @submit.prevent="store.fetchNetworks(1)"
    >
      <label for="network-search">Rechercher un réseau</label>
      <p id="network-search-hint" class="hint">
        Nom, commune ou département, par exemple «&nbsp;Hérault&nbsp;».
      </p>
      <input
        id="network-search"
        v-model="search"
        type="search"
        maxlength="100"
        autocomplete="off"
        aria-describedby="network-search-hint"
      />
      <CustomButton type="submit" variant="green">Rechercher</CustomButton>
    </form>
    <div class="filter">
      <label for="region-filter">Région</label>
      <select id="region-filter" v-model="region" @change="store.fetchNetworks(1)">
        <option value="">Toutes les régions</option>
        <option v-for="r in REGIONS" :key="r.code" :value="r.code">{{ r.name }}</option>
      </select>
    </div>
    <!-- Reads out the new count when the region or the search changes (RGAA 7.5). -->
    <p role="status" class="count">
      {{
        isLoading
          ? ''
          : `${total} réseau${total > 1 ? 'x' : ''}${search.trim() ? ` trouvé${total > 1 ? 's' : ''}` : ''}`
      }}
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
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    gap: 0.5rem;
  }

  .filter label {
    font-weight: bold;
  }

  .hint {
    flex-basis: 100%;
    margin: 0;
    text-align: center;
  }

  .filter input,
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
