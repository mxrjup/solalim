<script setup lang="ts">
  import { onMounted, ref } from 'vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage } from '@/config/axios'
  import { useAuthStore } from '@/modules/auth/store'
  import type { MembershipDto } from '@/modules/auth/types/AuthMeDto'
  import type { MessageDto } from '@/modules/message/types'
  import PageSelector from '@/modules/network/components/PageSelector.vue'
  import { buysIn, countdown, totalCents } from '../purchase'
  import { deliveryApi } from '../services/delivery.api'
  import { purchaseApi } from '../services/purchase.api'
  import {
    STATE_LABELS,
    frenchDay,
    priceText,
    type DeliveryDto,
    type DeliveryPageDto,
  } from '../types'

  const props = defineProps<{ membership: MembershipDto; messages: MessageDto[] }>()
  const networkId = props.membership.networkId
  const buys = buysIn(useAuthStore().user, networkId)

  // G9. The producer of a delivery finds this link on the page of their delivery.
  // The API answers 403 to a regulator without a subgroup.
  const { roles, subgroupId } = props.membership
  const managesPurchases =
    roles.includes('REFERENT') || (roles.includes('REGULATOR') && subgroupId !== null)

  const deliveries = ref<DeliveryPageDto | null>(null)
  /** What the caller ordered, by delivery. Absent: not read yet. */
  const mine = ref<Record<number, string>>({})
  const page = ref(1)
  const wantedPage = ref(1)
  const failure = ref('')
  const title = ref<HTMLElement>()
  let lastCall = 0

  async function load(wanted: number) {
    const call = ++lastCall
    wantedPage.value = wanted
    failure.value = ''
    try {
      const found = await deliveryApi.list(networkId, ['OPEN', 'ADMINS', 'FROZEN'], wanted)
      // A later click on « Suivant » answers for itself.
      if (call !== lastCall) return
      deliveries.value = found
      page.value = wanted
      await Promise.all(found.items.map(readMine))
    } catch (e) {
      if (call === lastCall)
        failure.value = apiErrorMessage(e, 'Impossible de charger les commandes. Réessayez.', {
          404: 'Ce réseau est masqué ou inactif : ses commandes ne sont pas accessibles.',
        })
    }
  }
  onMounted(() => load(1))

  /** The prices are read only for a delivery where the caller has purchases (RGESN). */
  async function readMine({ id, purchaseCount }: DeliveryDto) {
    try {
      const purchases = purchaseCount ? await purchaseApi.mine(id) : []
      const n = purchases.length
      mine.value[id] = n
        ? `Vos achats : ${n} produit${n > 1 ? 's' : ''}, ${priceText(totalCents(await deliveryApi.get(id), purchases))} €`
        : "Vous n'avez rien commandé"
    } catch {
      mine.value[id] = "Vos achats n'ont pas pu être lus"
    }
  }

  function retry() {
    title.value?.focus()
    return load(wantedPage.value)
  }

  const canOrder = (d: DeliveryDto) => buys && d.state === 'OPEN'
</script>

<template>
  <section class="card" :aria-labelledby="`titre-${networkId}`">
    <h2 :id="`titre-${networkId}`" ref="title" tabindex="-1">{{ membership.networkName }}</h2>

    <template v-if="messages.length">
      <h3>Messages du réseau</h3>
      <ul class="messages">
        <li v-for="m in messages" :key="m.id">
          <strong>{{ m.title }}</strong>
          <p>{{ m.text }}</p>
        </li>
      </ul>
    </template>

    <h3>Commandes en cours</h3>
    <template v-if="failure">
      <p role="alert" class="error">{{ failure }}</p>
      <CustomButton
        variant="white"
        :aria-label="`Réessayer de charger les commandes de ${membership.networkName}`"
        @click="retry"
        >Réessayer</CustomButton
      >
    </template>
    <p v-else-if="!deliveries">Chargement...</p>
    <p v-else-if="!deliveries.items.length">Aucune commande en cours.</p>
    <ul v-else class="deliveries">
      <li v-for="d in deliveries.items" :key="d.id">
        <h4>{{ d.name }}</h4>
        <ul class="facts">
          <li>État : {{ STATE_LABELS[d.state] }}</li>
          <li v-if="d.freezeDate && d.state === 'OPEN'">
            Commander au plus tard le {{ frenchDay(d.freezeDate)
            }}<strong v-if="countdown(d.freezeDate)"> ({{ countdown(d.freezeDate) }})</strong>
          </li>
          <li v-if="d.distributionDate">Distribution le {{ frenchDay(d.distributionDate) }}</li>
          <li v-if="mine[d.id]">{{ mine[d.id] }}</li>
        </ul>
        <CustomButton
          :variant="canOrder(d) ? 'green' : 'white'"
          :to="`/commandes/${d.id}/achats`"
          :aria-label="`${canOrder(d) ? 'Commander' : 'Voir la commande'} : ${d.name}, ${membership.networkName}`"
          >{{ canOrder(d) ? 'Commander' : 'Voir la commande' }}</CustomButton
        >
        <p v-if="managesPurchases">
          <RouterLink :to="`/commandes/${d.id}/achats-membres`"
            >Achats des membres<span class="visually-hidden"> : {{ d.name }}</span></RouterLink
          >
        </p>
      </li>
    </ul>
    <PageSelector
      v-if="deliveries && deliveries.total > deliveries.pageSize"
      :aria-label="`Pagination des commandes de ${membership.networkName}`"
      :page="page"
      :has-next="page * deliveries.pageSize < deliveries.total"
      @prev="load(page - 1)"
      @next="load(page + 1)"
    />
  </section>
</template>

<style scoped>
  .card {
    margin-bottom: var(--space-6);
    padding: var(--space-4) var(--space-6);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    overflow-wrap: anywhere;
  }

  h2,
  h3,
  h4 {
    margin-block: var(--space-2);
  }

  h3,
  h4 {
    font-size: var(--font-size-base);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .deliveries > li {
    padding-block: var(--space-4);
    border-top: 1px solid var(--color-border);
  }

  .facts {
    margin-bottom: var(--space-4);
  }

  /* Plain text: the line breaks of the author are kept. */
  .messages p {
    margin-top: 0;
    white-space: pre-line;
  }

  a:not(.custom-button) {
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
