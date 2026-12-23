<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage } from '@/config/axios'
  import { networkApi } from '../services/network.api'
  import type { NetworkPageDto } from '../types/NetworkResponseDto'
  import NetworkElement from './NetworkElement.vue'
  import PageSelector from './PageSelector.vue'

  // Inventory V1: the home page of a visitor lists the visible and active networks (the API gives no other).
  const networks = ref<NetworkPageDto | null>(null)
  const page = ref(1)
  const wantedPage = ref(1)
  const failure = ref('')
  const title = ref<HTMLElement>()
  let lastCall = 0

  const count = computed(() => {
    const total = networks.value?.total ?? 0
    return `${total} réseau${total > 1 ? 'x' : ''}`
  })

  async function load(wanted: number) {
    const call = ++lastCall
    wantedPage.value = wanted
    failure.value = ''
    try {
      const found = await networkApi.getPage(wanted)
      // A later click on « Suivant » answers for itself.
      if (call !== lastCall) return
      networks.value = found
      page.value = wanted
    } catch (e) {
      if (call === lastCall)
        failure.value = apiErrorMessage(e, 'Impossible de charger les réseaux. Réessayez.')
    }
  }

  // The button goes away with the error: the focus moves to the title first, then the page loads again.
  function retry() {
    title.value?.focus()
    return load(wantedPage.value)
  }

  onMounted(() => load(1))
</script>

<template>
  <section class="visitor-networks" aria-labelledby="rejoindre-titre">
    <h2 id="rejoindre-titre" ref="title" tabindex="-1">Rejoindre un réseau</h2>
    <p>Choisissez un réseau, puis cliquez sur « Rejoindre ». Il faut un compte : on vous le propose.</p>
    <!-- The list and the page selector stay under the error: the focus is not lost (RGAA 12.8). -->
    <template v-if="failure">
      <p role="alert" class="error">{{ failure }}</p>
      <CustomButton variant="white" @click="retry">Réessayer</CustomButton>
    </template>
    <p v-if="!networks && !failure" role="status">Chargement...</p>
    <template v-if="networks">
      <p role="status">{{ count }}</p>
      <ul v-if="networks.items.length" role="list">
        <li v-for="n in networks.items" :key="n.id">
          <NetworkElement :network="n" :level="3">
            <!-- The visible text « Rejoindre » stays at the start of the name (RGAA 6.1). -->
            <CustomButton
              variant="white"
              :to="`/connexion?redirect=/network/${n.id}`"
              :aria-label="`Rejoindre le réseau ${n.name}`"
              >Rejoindre</CustomButton
            >
          </NetworkElement>
        </li>
      </ul>
      <p v-else>Il n'y a pas encore de réseau.</p>
      <PageSelector
        v-if="networks.total > networks.pageSize"
        :page="page"
        :has-next="page * networks.pageSize < networks.total"
        @prev="load(page - 1)"
        @next="load(page + 1)"
      />
    </template>
  </section>
</template>

<style scoped>
  .visitor-networks {
    margin: 2rem auto 0;
    /* No side padding: the main already has one, and at 320 px the page must not scroll sideways (RGAA 10.11). */
    padding: 0;
    text-align: center;
  }

  ul {
    list-style: none;
    padding: 0;
    margin: 0 0 1rem;
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
    justify-content: center;
    align-items: flex-start;
  }

  li {
    width: 100%;
    max-width: 400px;
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
