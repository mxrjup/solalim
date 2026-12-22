<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage } from '@/config/axios'
  import { useAuthStore } from '@/modules/auth/store'
  import { deliveryApi } from '@/modules/delivery/services/delivery.api'
  import { networkApi } from '../services/network.api'
  import type { NetworkPageDto, NetworkResponseDto } from '../types/NetworkResponseDto'
  import { placeOf } from '../place'
  import PageSelector from './PageSelector.vue'

  // Inventory C1: my networks with their open deliveries, then the networks I have not joined.
  const auth = useAuthStore()
  const memberships = computed(() => auth.user?.memberships ?? [])

  /** What each network says of its deliveries. Absent: not read yet. */
  const open = ref<Record<number, { count: number; text: string }>>({})

  async function readOpen(networkId: number) {
    try {
      const { total } = await deliveryApi.list(networkId, ['OPEN'])
      const s = total > 1 ? 's' : ''
      open.value[networkId] = {
        count: total,
        text: total ? `${total} commande${s} ouverte${s}` : 'Aucune commande ouverte',
      }
    } catch (e) {
      open.value[networkId] = {
        count: 0,
        text: apiErrorMessage(e, "Les commandes n'ont pas pu être lues. Rechargez la page.", {
          404: 'Ce réseau est masqué ou inactif.',
        }),
      }
    }
  }

  const isCandidate = (roles: string[]) => roles.every((r) => r === 'CANDIDATE')

  const networks = ref<NetworkPageDto | null>(null)
  const page = ref(1)
  const wantedPage = ref(1)
  const failure = ref('')
  const othersTitle = ref<HTMLElement>()
  let lastCall = 0
  // shortcut: the API does not leave out my networks, a page can show fewer than 10; add a filter there if needed.
  const others = computed(() =>
    (networks.value?.items ?? []).filter(
      (n) => !memberships.value.some((m) => m.networkId === n.id),
    ),
  )

  const hiddenText = (n: NetworkResponseDto) =>
    [!n.visible && 'Réseau masqué', !n.active && 'Réseau inactif'].filter(Boolean).join(', ')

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

  function retry() {
    othersTitle.value?.focus()
    return load(wantedPage.value)
  }

  onMounted(() => {
    // A candidate is not a member yet: the API gives them no delivery.
    for (const m of memberships.value) if (!isCandidate(m.roles)) void readOpen(m.networkId)
    void load(1)
  })
</script>

<template>
  <div class="networks">
    <section aria-labelledby="mes-reseaux">
      <h2 id="mes-reseaux">Mes réseaux</h2>
      <p v-if="!memberships.length">
        Vous n'êtes membre d'aucun réseau. Choisissez un réseau dans la liste ci-dessous, puis
        demandez à le rejoindre.
      </p>
      <template v-else>
        <ul>
          <li v-for="m in memberships" :key="m.networkId">
            <RouterLink :to="`/network/${m.networkId}`">{{ m.networkName }}</RouterLink>
            <span v-if="isCandidate(m.roles)">Candidature en attente</span>
            <strong v-else-if="open[m.networkId]?.count" class="open">{{
              open[m.networkId]!.text
            }}</strong>
            <span v-else>{{ open[m.networkId]?.text ?? 'Chargement...' }}</span>
          </li>
        </ul>
        <CustomButton
          v-if="memberships.some((m) => !isCandidate(m.roles))"
          variant="green"
          to="/mes-commandes"
          >Voir les commandes en cours</CustomButton
        >
      </template>
    </section>

    <section aria-labelledby="autres-reseaux">
      <h2 id="autres-reseaux" ref="othersTitle" tabindex="-1">Autres réseaux</h2>
      <template v-if="failure">
        <p role="alert" class="error">{{ failure }}</p>
        <CustomButton variant="white" @click="retry">Réessayer</CustomButton>
      </template>
      <p v-else-if="!networks" role="status">Chargement...</p>
      <p v-else-if="!others.length">
        {{
          networks.total > networks.pageSize
            ? 'Vous êtes déjà dans tous les réseaux de cette page.'
            : "Il n'y a pas d'autre réseau."
        }}
      </p>
      <ul v-else>
        <li v-for="n in others" :key="n.id">
          <RouterLink :to="`/network/${n.id}`">{{ n.name }}</RouterLink>
          <!-- Only an admin or a manager of the network receives it when it is hidden or inactive. -->
          <strong v-if="!n.visible || !n.active">{{ hiddenText(n) }}</strong>
          <span v-if="placeOf(n)">{{ placeOf(n) }}</span>
        </li>
      </ul>
      <PageSelector
        v-if="networks && networks.total > networks.pageSize"
        :page="page"
        :has-next="page * networks.pageSize < networks.total"
        @prev="load(page - 1)"
        @next="load(page + 1)"
      />
      <p>
        <RouterLink to="/network">Chercher un réseau par nom, commune ou région</RouterLink>
      </p>
    </section>
  </div>
</template>

<style scoped>
  .networks {
    max-width: 48rem;
    margin: 0 auto;
    overflow-wrap: anywhere;
  }

  section {
    margin-bottom: var(--space-6);
    padding: var(--space-4) var(--space-6);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }

  h2 {
    margin-block: var(--space-2);
  }

  ul {
    margin: 0 0 var(--space-4);
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: var(--space-2) var(--space-4);
    padding-block: var(--space-4);
    border-top: 1px solid var(--color-border);
  }

  a:not(.custom-button) {
    color: var(--color-primary);
  }

  .open {
    padding: 0.1rem 0.6rem;
    border: 2px solid currentColor;
    border-radius: 1rem;
  }

  .networks :deep(.custom-button) {
    padding-inline: 1.5rem;
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
