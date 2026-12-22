<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import { useRoute } from 'vue-router'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage } from '@/config/axios'
  import { useAuthStore } from '@/modules/auth/store'
  import { can } from '@/modules/auth/permissions'
  import PageSelector from '@/modules/network/components/PageSelector.vue'
  import { networkApi } from '@/modules/network/services/network.api'
  import type { NetworkResponseDto } from '@/modules/network/types/NetworkResponseDto'
  import { crosstabApi, type CrosstabDto, type CrosstabQuery } from '../services/crosstab.api'
  import { STATE_LABELS, priceText, type DeliveryState } from '../types'

  // Inventory G12: who bought in which deliveries of a network, for the chosen states.
  const id = Number(useRoute().params.id)
  const auth = useAuthStore()
  const STATES = Object.keys(STATE_LABELS) as DeliveryState[]

  const network = ref<NetworkResponseDto | null>(null)
  const states = ref<DeliveryState[]>(['OPEN', 'ADMINS', 'FROZEN'])
  const table = ref<CrosstabDto | null>(null)
  /** What the table on screen answers: the PDF asks for the same. */
  const shown = ref<CrosstabQuery | null>(null)
  const wantedPage = ref(1)
  const isLoading = ref(true)
  const failure = ref('')
  const title = ref<HTMLElement>()
  let lastCall = 0

  const manages = computed(() =>
    can(auth.user, 'editNetwork', id, network.value?.commune?.region.code ?? null),
  )
  const regulates = computed(() =>
    auth.user?.memberships.some((m) => m.networkId === id && m.roles.includes('REGULATOR')),
  )
  /** The API answers 403 on a page where a producer has no delivery: they ask for their own only. */
  const mine = computed(() => !manages.value && !regulates.value)

  const status = computed(() => {
    if (!states.value.length) return 'Choisissez au moins un état.'
    if (failure.value) return ''
    if (isLoading.value || !table.value) return 'Chargement...'
    const { total, buyers } = table.value
    if (!total) return 'Aucune commande dans ces états.'
    return `${total} commande${total > 1 ? 's' : ''}, ${buyers.length} acheteur${buyers.length > 1 ? 's' : ''} sur cette page`
  })
  const cell = (cents: number | null) => (cents === null ? '' : `${priceText(cents)} €`)

  async function load(page: number) {
    const call = ++lastCall
    wantedPage.value = page
    failure.value = ''
    isLoading.value = true
    if (!states.value.length) return
    try {
      network.value ??= await networkApi.getOne(id)
      const query = { states: [...states.value], page, mine: mine.value }
      const found = await crosstabApi.get(id, query)
      // A later choice answers for itself.
      if (call !== lastCall) return
      table.value = found
      shown.value = query
      isLoading.value = false
    } catch (e) {
      if (call !== lastCall) return
      failure.value = apiErrorMessage(e, 'Impossible de charger le tableau. Réessayez.', {
        403: "Vous ne pouvez lire les achats d'aucune de ces commandes.",
        404: "Ce réseau n'existe pas, ou vous n'y avez pas accès.",
      })
    }
  }
  onMounted(() => load(1))

  function changeStates() {
    // The pages counted before are those of other states.
    table.value = null
    return load(1)
  }

  function retry() {
    title.value?.focus()
    return load(wantedPage.value)
  }
</script>

<template>
  <div class="content">
    <CustomButton variant="white" to="/administration">Retour à l'administration</CustomButton>
    <h1 ref="title" tabindex="-1">Achats par commande</h1>
    <p v-if="network">
      <strong>{{ network.name }}</strong>. Le tableau montre qui a acheté dans quelles commandes, la
      plus récente d'abord.
      <template v-if="mine">Vous voyez seulement vos commandes.</template>
      <template v-else-if="!manages"
        >Vos propres commandes sont complètes. Les autres montrent seulement votre
        sous-groupe.</template
      >
    </p>

    <fieldset>
      <legend>États des commandes</legend>
      <label v-for="s in STATES" :key="s">
        <input v-model="states" type="checkbox" :value="s" @change="changeStates" />
        {{ STATE_LABELS[s] }}
      </label>
    </fieldset>

    <template v-if="failure">
      <p role="alert" class="error">{{ failure }}</p>
      <CustomButton variant="white" @click="retry">Réessayer</CustomButton>
    </template>
    <!-- Reads out the result when the states or the page change (RGAA 7.5). -->
    <p role="status" class="status">{{ status }}</p>

    <!-- No amounts of other states or of another page under the new choice. -->
    <template v-if="!isLoading && table?.deliveries.length && shown">
      <p>
        <!-- `download`: the page stays open when the API refuses, instead of showing its raw answer. -->
        <a :href="crosstabApi.pdfUrl(id, shown)" download>Télécharger ce tableau (PDF)</a>
        <br />
        Si le téléchargement échoue, rechargez la page : elle dit pourquoi.
      </p>
      <p v-if="!table.buyers.length">Aucun achat dans ces commandes.</p>
      <!-- Focusable: a keyboard user can scroll the table. -->
      <div v-else class="scroll" tabindex="0" role="region" aria-label="Tableau des achats">
        <table>
          <caption>
            Montant des achats, par acheteur et par commande
          </caption>
          <thead>
            <tr>
              <th scope="col">Acheteur</th>
              <th v-for="d in table.deliveries" :key="d.id" scope="col">
                {{ d.name }} ({{ STATE_LABELS[d.state].toLowerCase() }})
              </th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="b in table.buyers" :key="b.userId">
              <th scope="row">{{ b.firstName }} {{ b.lastName }}</th>
              <td v-for="(amount, i) in b.amounts" :key="table.deliveries[i]!.id">
                {{ cell(amount) }}
              </td>
              <td>{{ cell(b.totalCents) }}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              <td v-for="(amount, i) in table.totals.amounts" :key="table.deliveries[i]!.id">
                {{ cell(amount) }}
              </td>
              <td>{{ cell(table.totals.totalCents) }}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </template>
    <!-- Stays during the load of a page: the keyboard focus is on it. -->
    <PageSelector
      v-if="table && (wantedPage > 1 || table.total > table.pageSize)"
      :page="wantedPage"
      :has-next="wantedPage * table.pageSize < table.total"
      @prev="load(wantedPage - 1)"
      @next="load(wantedPage + 1)"
    />
  </div>
</template>

<style scoped>
  .content {
    width: 100%;
    max-width: 72rem;
    margin: 0 auto;
    overflow-wrap: anywhere;
  }

  .content :deep(.custom-button) {
    padding-inline: 1.5rem;
  }

  fieldset {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-6);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }

  .status {
    font-weight: 600;
  }

  .status:empty {
    margin: 0;
  }

  /* A wide table scrolls inside its box, the page does not (RGAA 10.11). */
  .scroll {
    margin-bottom: var(--space-4);
    overflow-x: auto;
    overflow-wrap: normal;
  }

  table {
    border-collapse: collapse;
  }

  caption {
    text-align: left;
  }

  th,
  td {
    padding: var(--space-2);
    border-bottom: 1px solid var(--color-border);
    text-align: left;
  }

  td {
    white-space: nowrap;
  }

  a:not(.custom-button) {
    color: var(--color-primary);
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
