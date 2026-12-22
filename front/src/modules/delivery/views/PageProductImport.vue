<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage, isNotFound } from '@/config/axios'
  import { useAuthStore } from '@/modules/auth/store'
  import PageSelector from '@/modules/network/components/PageSelector.vue'
  import { networkApi } from '@/modules/network/services/network.api'
  import type { NetworkResponseDto } from '@/modules/network/types/NetworkResponseDto'
  import ManagedNetworkSelect from '../components/ManagedNetworkSelect.vue'
  import { managesNetwork, mayChangeDelivery } from '../rights'
  import { deliveryApi } from '../services/delivery.api'
  import { productApi } from '../services/product.api'
  import {
    STATE_LABELS,
    isEditable,
    priceText,
    type DeliveryDetailDto,
    type DeliveryPageDto,
    type DeliveryState,
  } from '../types'

  // Inventory G6: import products of older deliveries. The caller manages the network of the source, or is its producer.
  const id = Number(useRoute().params.id)
  const router = useRouter()
  const auth = useAuthStore()
  const ALL_STATES = Object.keys(STATE_LABELS) as DeliveryState[]

  const target = ref<DeliveryDetailDto | null>(null)
  const network = ref<NetworkResponseDto | null>(null)
  const loadFailure = ref('')
  const missing = ref(false)
  const failure = ref('')
  const importFailure = ref('')

  const deliveries = ref<DeliveryPageDto | null>(null)
  const page = ref(1)
  const source = ref<DeliveryDetailDto | null>(null)
  const chosen = ref<number[]>([])
  const title = ref<HTMLElement>()
  const sourceTitle = ref<HTMLElement>()
  let lastCall = 0
  let lastOpen = 0
  let isLeft = false
  onBeforeUnmount(() => (isLeft = true))
  let isImporting = false

  const others = computed(() => deliveries.value?.items.filter((d) => d.id !== id) ?? [])

  async function load() {
    loadFailure.value = ''
    try {
      const found = await deliveryApi.get(id)
      const home = await networkApi.getOne(found.networkId)
      if (!mayChangeDelivery(auth.user, found, home)) return await router.replace('/interdit')
      network.value = home
      target.value = found
    } catch (e) {
      missing.value = isNotFound(e)
      loadFailure.value = apiErrorMessage(e, 'Impossible de charger la commande. Réessayez.', {
        404: "Cette commande n'existe pas, ou vous n'y avez pas accès.",
      })
    }
  }
  onMounted(load)

  function retry() {
    title.value?.focus()
    return load()
  }

  async function list(wanted: number) {
    const call = ++lastCall
    failure.value = ''
    try {
      const found = await deliveryApi.list(
        network.value!.id,
        ALL_STATES,
        wanted,
        !managesNetwork(auth.user, network.value!),
      )
      // A later choice answers for itself.
      if (call !== lastCall) return
      deliveries.value = found
      page.value = wanted
    } catch (e) {
      if (call === lastCall)
        failure.value = apiErrorMessage(e, 'Impossible de charger les commandes. Réessayez.')
    }
  }
  watch(network, () => {
    deliveries.value = null
    source.value = null
    lastOpen++
    if (target.value && !isEditable(target.value.state)) return
    void list(1)
  })

  async function open(deliveryId: number) {
    const call = ++lastOpen
    failure.value = ''
    try {
      const found = await deliveryApi.get(deliveryId)
      if (call !== lastOpen) return
      source.value = found
      importFailure.value = ''
      chosen.value = found.products.map((p) => p.id)
      await nextTick()
      sourceTitle.value?.focus()
    } catch (e) {
      if (call === lastOpen)
        failure.value = apiErrorMessage(e, 'Impossible de charger les produits. Réessayez.')
    }
  }

  async function importChosen() {
    if (isImporting) return
    importFailure.value = ''
    // In the order of the source, not in the order of the clicks.
    const ids = source.value!.products.map((p) => p.id).filter((p) => chosen.value.includes(p))
    if (!ids.length) {
      importFailure.value = 'Choisissez au moins un produit.'
      return
    }
    isImporting = true
    try {
      await productApi.import(id, ids)
      // The copies exist: a page that does not open must not invite to import them again.
      if (!isLeft)
        await router.push(`/commandes/${id}/produits`).catch(() => {
          source.value = null
          failure.value = 'Les produits sont importés. Cliquez sur « Retour aux produits ».'
        })
    } catch (e) {
      importFailure.value = apiErrorMessage(
        e,
        "Les produits n'ont pas pu être importés. Réessayez.",
        {
          400: 'Une commande a 500 produits au plus. Choisissez moins de produits.',
          404: "Un de ces produits ou la commande n'existe plus. Rechargez la page.",
          DELIVERY_STATE: 'La commande a changé entre-temps. Rechargez la page, puis réessayez.',
        },
      )
    } finally {
      isImporting = false
    }
  }
</script>

<template>
  <div class="content">
    <CustomButton variant="white" :to="`/commandes/${id}/produits`"
      >Retour aux produits</CustomButton
    >
    <h1 ref="title" tabindex="-1">Importer des produits</h1>

    <template v-if="loadFailure">
      <p role="alert" class="error">{{ loadFailure }}</p>
      <CustomButton v-if="!missing" variant="white" @click="retry">Réessayer</CustomButton>
    </template>
    <p v-else-if="!target || !network" role="status">Chargement...</p>
    <p v-else-if="!isEditable(target.state)">Une commande gelée ou terminée ne se modifie plus.</p>

    <template v-else>
      <p>
        Les produits choisis sont copiés à la fin de la commande <strong>{{ target.name }}</strong>,
        sans leur quota.
      </p>
      <h2>1. Choisir la commande à reprendre</h2>
      <ManagedNetworkSelect v-model="network" label="Réseau" />
      <p role="status">
        {{
          !deliveries
            ? failure
              ? ''
              : 'Chargement des commandes...'
            : others.length
              ? `Commandes de ${network.name}, page ${page}.`
              : 'Aucune autre commande sur cette page.'
        }}
      </p>
      <ul v-if="others.length" class="orders">
        <li v-for="d in others" :key="d.id">
          {{ d.name }}, {{ STATE_LABELS[d.state].toLowerCase()
          }}<template v-if="d.producer"
            >, {{ d.producer.firstName }} {{ d.producer.lastName }}</template
          >
          <CustomButton
            variant="white"
            :aria-label="`Voir les produits de ${d.name}`"
            @click="open(d.id)"
            >Voir les produits</CustomButton
          >
        </li>
      </ul>
      <PageSelector
        v-if="deliveries && deliveries.total > deliveries.pageSize"
        :page="page"
        :has-next="page * deliveries.pageSize < deliveries.total"
        @prev="list(page - 1)"
        @next="list(page + 1)"
      />
      <p v-if="failure" role="alert" class="error">{{ failure }}</p>

      <template v-if="source">
        <h2 ref="sourceTitle" tabindex="-1">2. Choisir les produits de « {{ source.name }} »</h2>
        <p v-if="!source.products.length">Cette commande n'a pas de produit.</p>
        <form v-else @submit.prevent="importChosen">
          <fieldset>
            <legend>Produits à importer</legend>
            <div v-for="p in source.products" :key="p.id" class="check">
              <input :id="`produit-${p.id}`" v-model="chosen" type="checkbox" :value="p.id" />
              <label :for="`produit-${p.id}`"
                >{{ p.name }}, {{ priceText(p.priceCents) }} € ({{ p.unit }})</label
              >
            </div>
          </fieldset>
          <p v-if="importFailure" role="alert" class="error">{{ importFailure }}</p>
          <CustomButton variant="green" type="submit">Importer les produits cochés</CustomButton>
        </form>
      </template>
    </template>
  </div>
</template>

<style scoped>
  .content {
    width: 100%;
    max-width: 48rem;
    margin: 0 auto;
    overflow-wrap: anywhere;
  }

  .content :deep(.custom-button) {
    padding-inline: 1.5rem;
  }

  .orders {
    padding: 0;
    list-style: none;
  }

  .orders li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2) var(--space-4);
    padding-block: var(--space-2);
    border-bottom: 1px solid var(--color-border);
  }

  fieldset {
    margin-block: var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }

  .check {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
    padding-block: var(--space-1);
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
