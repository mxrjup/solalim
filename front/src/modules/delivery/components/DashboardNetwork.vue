<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import { useRouter } from 'vue-router'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage } from '@/config/axios'
  import { useAuthStore } from '@/modules/auth/store'
  import { can } from '@/modules/auth/permissions'
  import PageSelector from '@/modules/network/components/PageSelector.vue'
  import { placeOf, statesOf } from '@/modules/network/place'
  import type { NetworkResponseDto } from '@/modules/network/types/NetworkResponseDto'
  import { deliveryApi } from '../services/delivery.api'
  import { ACTIVE_STATES, STATE_LABELS, frenchDay, type DeliveryPageDto } from '../types'

  /** `pending`: number of candidacies waiting; null when unknown. */
  const props = defineProps<{ network: NetworkResponseDto; pending: number | null }>()

  const auth = useAuthStore()
  const router = useRouter()
  const deliveries = ref<DeliveryPageDto | null>(null)
  const page = ref(1)
  const failure = ref('')
  let lastCall = 0
  // A producer sees the network here too, without its management links.
  const manages = computed(() =>
    can(auth.user, 'editNetwork', props.network.id, props.network.commune?.region.code ?? null),
  )

  async function load(wanted: number) {
    const call = ++lastCall
    page.value = wanted
    failure.value = ''
    try {
      // P1: a producer sees their own deliveries only.
      const found = await deliveryApi.list(props.network.id, ACTIVE_STATES, wanted, !manages.value)
      // A later click on « Suivant » answers for itself.
      if (call !== lastCall) return
      // The page emptied meanwhile (orders finished or deleted).
      if (!found.items.length && wanted > 1) return await load(1)
      deliveries.value = found
    } catch (e) {
      if (call !== lastCall) return
      failure.value = apiErrorMessage(e, 'Impossible de charger les commandes. Réessayez.', {
        404: 'Ce réseau est masqué ou inactif : ses commandes ne sont pas accessibles.',
      })
    }
  }
  onMounted(() => load(1))

  // G5, P2: one click creates an empty delivery, in preparation, then opens it.
  // Not `disabled` on the button: the keyboard focus would be lost after a failure (RGAA 12.8).
  let isCreating = false
  const creationFailure = ref('')
  async function create() {
    if (isCreating) return
    isCreating = true
    creationFailure.value = ''
    try {
      const { id } = await deliveryApi.create(props.network.id)
      // The order exists: a page that does not open must not invite to create a second one.
      await router.push(`/commandes/${id}`).catch(async () => {
        creationFailure.value = 'La commande est créée. Ouvrez-la dans la liste.'
        await load(1)
      })
    } catch (e) {
      creationFailure.value = apiErrorMessage(e, "La commande n'a pas pu être créée. Réessayez.", {
        404: 'Ce réseau est masqué ou inactif : ses commandes ne sont pas accessibles.',
        NETWORK_INACTIVE: 'Ce réseau est inactif : il ne peut pas avoir de nouvelle commande.',
      })
    } finally {
      isCreating = false
    }
  }
</script>

<template>
  <section :id="`reseau-${network.id}`" class="card" :aria-labelledby="`titre-${network.id}`">
    <h2 :id="`titre-${network.id}`">{{ network.name }}</h2>
    <p>{{ [placeOf(network), ...statesOf(network)].filter(Boolean).join(' · ') }}</p>

    <p v-if="manages && pending">
      <RouterLink to="/candidatures"
        >{{ pending }} candidature{{ pending > 1 ? 's' : '' }} en attente</RouterLink
      >
    </p>

    <h3>Commandes en cours</h3>
    <template v-if="failure">
      <p role="alert" class="error">{{ failure }}</p>
      <CustomButton
        variant="white"
        :aria-label="`Réessayer de charger les commandes de ${network.name}`"
        @click="load(page)"
        >Réessayer</CustomButton
      >
    </template>
    <p v-else-if="!deliveries">Chargement...</p>
    <p v-else-if="!deliveries.items.length">
      {{ manages ? 'Aucune commande en cours.' : "Vous n'avez aucune commande en cours." }}
    </p>
    <template v-else>
      <p v-if="deliveries.total > deliveries.pageSize">
        {{ manages ? '' : 'Vos ' }}{{ deliveries.total }} commandes en cours, la plus récente
        d'abord.
      </p>
      <ul>
        <li v-for="d in deliveries.items" :key="d.id">
          <RouterLink :to="`/commandes/${d.id}`">{{ d.name }}</RouterLink> :
          {{ STATE_LABELS[d.state] }}
          <ul class="facts">
            <li v-if="d.freezeDate">Commander avant le {{ frenchDay(d.freezeDate) }}</li>
            <li v-if="d.distributionDate">Distribution le {{ frenchDay(d.distributionDate) }}</li>
            <li>
              Producteur :
              {{ d.producer ? `${d.producer.firstName} ${d.producer.lastName}` : 'aucun' }}
            </li>
            <li v-if="!d.purchaseCount">Sans achat</li>
          </ul>
        </li>
      </ul>
    </template>
    <!-- Also after a failure: the way back stays. One page can hold 10 of them: each has its name (RGAA 12.6). -->
    <PageSelector
      v-if="deliveries && deliveries.total > deliveries.pageSize"
      :aria-label="`Pages des commandes de ${network.name}`"
      :page="page"
      :has-next="page * deliveries.pageSize < deliveries.total"
      @prev="load(page - 1)"
      @next="load(page + 1)"
    />
    <p v-if="creationFailure" role="alert" class="error">{{ creationFailure }}</p>
    <CustomButton variant="white" class="create" @click="create">
      Créer une commande<span class="visually-hidden"> pour {{ network.name }}</span>
    </CustomButton>

    <h3>Actions</h3>
    <!-- The hidden name keeps each link clear out of its context (RGAA 6.1). -->
    <ul class="actions">
      <li>
        <RouterLink :to="`/network/${network.id}`"
          >Voir<span class="visually-hidden"> {{ network.name }}</span></RouterLink
        >
      </li>
      <template v-if="manages">
        <li
          v-for="[label, path] in [
            ['Modifier', 'edit'],
            ['Membres', 'membres'],
            ['Sous-groupes', 'sous-groupes'],
          ]"
          :key="path"
        >
          <RouterLink :to="`/network/${network.id}/${path}`"
            >{{ label }}<span class="visually-hidden"> de {{ network.name }}</span></RouterLink
          >
        </li>
      </template>
      <li>
        <RouterLink :to="`/network/${network.id}/archives`"
          >Archives<span class="visually-hidden">
            des commandes de {{ network.name }}</span
          ></RouterLink
        >
      </li>
      <li>
        <RouterLink :to="`/network/${network.id}/achats`"
          >Achats par commande<span class="visually-hidden">
            de {{ network.name }}</span
          ></RouterLink
        >
      </li>
      <li>
        <RouterLink :to="`/network/${network.id}/annuaire`"
          >Annuaire<span class="visually-hidden"> de {{ network.name }}</span></RouterLink
        >
      </li>
      <li>
        <RouterLink :to="`/network/${network.id}/messages`"
          >Messages<span class="visually-hidden"> de {{ network.name }}</span></RouterLink
        >
      </li>
    </ul>
  </section>
</template>

<style scoped>
  .card {
    margin-bottom: var(--space-6);
    padding: var(--space-4) var(--space-6);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }

  h2,
  h3 {
    margin-block: var(--space-2);
  }

  h3 {
    font-size: var(--font-size-base);
  }

  ul {
    margin: 0;
    padding-left: var(--space-6);
  }

  li {
    margin-bottom: var(--space-2);
  }

  .create {
    margin-block: var(--space-2);
  }

  .facts,
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--space-6);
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

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
