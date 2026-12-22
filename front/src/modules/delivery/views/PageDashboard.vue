<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage } from '@/config/axios'
  import { useAuthStore } from '@/modules/auth/store'
  import { can } from '@/modules/auth/permissions'
  import PageSelector from '@/modules/network/components/PageSelector.vue'
  import { candidacyAnswerApi } from '@/modules/network/services/candidacyAnswer.api'
  import { networkApi } from '@/modules/network/services/network.api'
  import type { NetworkPageDto } from '@/modules/network/types/NetworkResponseDto'
  import {
    PENDING_LIMIT,
    type PendingCandidacyDto,
  } from '@/modules/network/types/PendingCandidacyDto'
  import DashboardNetwork from '../components/DashboardNetwork.vue'

  // Inventory G1 (managers) and P1 (producers).
  const auth = useAuthStore()
  const networks = ref<NetworkPageDto | null>(null)
  const page = ref(1)
  const failure = ref('')
  const candidacies = ref<PendingCandidacyDto[] | null>(null)
  const answers = computed(() => can(auth.user, 'answerCandidacies'))
  const status = computed(() => {
    if (failure.value) return ''
    if (!networks.value) return 'Chargement...'
    const n = networks.value.total
    return n ? `${n} réseau${n > 1 ? 'x' : ''}` : 'Vous ne gérez aucun réseau.'
  })
  const wantedPage = ref(1)
  let lastCall = 0

  async function load(wanted: number) {
    const call = ++lastCall
    wantedPage.value = wanted
    failure.value = ''
    try {
      const found = await networkApi.getManaged(wanted)
      // A later click on « Suivant » answers for itself.
      if (call !== lastCall) return
      networks.value = found
      page.value = wanted
    } catch (e) {
      if (call === lastCall)
        failure.value = apiErrorMessage(e, 'Impossible de charger vos réseaux. Réessayez.')
    }
  }

  onMounted(async () => {
    // The counts are a help only: the page stays usable without them.
    if (answers.value)
      candidacyAnswerApi
        .pending()
        .then((list) => (candidacies.value = list))
        .catch(() => undefined)
    await load(1)
  })

  /** null = unknown: not read, or the API cut the list. */
  function pendingOf(networkId: number): number | null {
    if (!candidacies.value || candidacies.value.length >= PENDING_LIMIT) return null
    return candidacies.value.filter((c) => c.networkId === networkId).length
  }
</script>

<template>
  <div class="content">
    <h1>Administration</h1>
    <CustomButton v-if="answers" variant="white" to="/candidatures">
      Candidatures en attente
    </CustomButton>
    <p role="status">{{ status }}</p>
    <template v-if="failure">
      <p role="alert" class="error">{{ failure }}</p>
      <CustomButton variant="white" @click="load(wantedPage)">Réessayer</CustomButton>
    </template>

    <template v-if="networks">
      <nav v-if="networks.items.length > 1" aria-label="Aller à un réseau">
        <ul class="jump">
          <li v-for="n in networks.items" :key="n.id">
            <a :href="`#reseau-${n.id}`">{{ n.name }}</a>
          </li>
        </ul>
      </nav>
      <DashboardNetwork
        v-for="n in networks.items"
        :key="n.id"
        :network="n"
        :pending="pendingOf(n.id)"
      />
      <PageSelector
        v-if="networks.total > networks.pageSize"
        :page="page"
        :has-next="page * networks.pageSize < networks.total"
        @prev="load(page - 1)"
        @next="load(page + 1)"
      />
    </template>
  </div>
</template>

<style scoped>
  .content {
    width: 100%;
    max-width: 60rem;
    margin: 0 auto;
  }

  .content :deep(.custom-button) {
    padding-inline: 1.5rem;
  }

  .jump {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-6);
    padding: 0;
    list-style: none;
  }

  a {
    color: var(--color-primary);
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
