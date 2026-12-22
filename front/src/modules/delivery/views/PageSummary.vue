<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import { useRoute } from 'vue-router'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage } from '@/config/axios'
  import { subgroupApi } from '@/modules/network/services/subgroup.api'
  import type { SubgroupDto } from '@/modules/network/types/SubgroupDto'
  import { deliveryApi } from '../services/delivery.api'
  import { purchaseApi } from '../services/purchase.api'
  import { EXPORTS, exportUrl, type PurchaseSummaryDto } from '../summary'
  import { frenchDecimal, priceText, type DeliveryDetailDto } from '../types'

  // Inventory G11, P5: totals by product and by buyer. The back limits a regulator to their own subgroups.
  const id = Number(useRoute().params.id)

  const delivery = ref<DeliveryDetailDto | null>(null)
  const summary = ref<PurchaseSummaryDto | null>(null)
  /** The subgroups that have a buyer the caller may read. */
  const subgroups = ref<SubgroupDto[]>([])
  const subgroupId = ref<number | ''>('')
  const showEmpty = ref(false)
  const failure = ref('')
  const title = ref<HTMLElement>()
  let lastCall = 0

  const products = computed(() =>
    (summary.value?.products ?? []).filter((p) => showEmpty.value || Number(p.quantity) > 0),
  )
  const buyers = computed(() =>
    (summary.value?.buyers ?? []).filter((b) => showEmpty.value || b.lines.length),
  )
  const hasUnknownWeight = computed(() =>
    (summary.value?.products ?? []).some((p) => p.weightKg === null && Number(p.quantity) > 0),
  )
  const names = computed(() => new Map(summary.value?.products.map((p) => [p.productId, p.name])))
  const kg = (weight: string | null) => (weight === null ? '' : `${frenchDecimal(weight)} kg`)

  async function load() {
    const call = ++lastCall
    failure.value = ''
    // No totals of another subgroup under the new choice.
    summary.value = null
    try {
      const [found, totals] = await Promise.all([
        delivery.value ?? deliveryApi.get(id),
        purchaseApi.summary(id, subgroupId.value || undefined),
      ])
      // A later choice of subgroup answers for itself.
      if (call !== lastCall) return
      const isFirst = !delivery.value
      delivery.value = found
      summary.value = totals
      if (!isFirst) return
      const used = new Set(totals.buyers.map((b) => b.subgroupId))
      // All in the same subgroup, or in none: nothing to choose. Without the names, the summary of all stays usable.
      if (used.size > 1)
        subgroups.value = await subgroupApi
          .list(found.networkId)
          .then((all) => all.filter((s) => used.has(s.id)))
          .catch(() => [])
    } catch (e) {
      if (call !== lastCall) return
      failure.value = apiErrorMessage(e, 'Impossible de charger le récapitulatif. Réessayez.', {
        403: 'Cette page est réservée à ceux qui gèrent la commande et aux régulateurs.',
        404: "Cette commande n'existe pas, ou vous n'y avez pas accès.",
      })
    }
  }
  onMounted(load)

  function retry() {
    title.value?.focus()
    return load()
  }
</script>

<template>
  <div class="content">
    <CustomButton variant="white" :to="`/commandes/${id}/achats-membres`"
      >Retour aux achats des membres</CustomButton
    >
    <h1 ref="title" tabindex="-1">Récapitulatif de la commande</h1>
    <p v-if="delivery">
      Commande <strong>{{ delivery.name }}</strong>. Un régulateur voit seulement les totaux de son
      sous-groupe.
    </p>

    <div v-if="delivery" class="options">
      <p v-if="subgroups.length">
        <label for="sous-groupe">Sous-groupe</label>
        <select id="sous-groupe" v-model="subgroupId" @change="load">
          <option value="">Tous les acheteurs</option>
          <option v-for="s in subgroups" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
      </p>
      <p>
        <input id="vides" v-model="showEmpty" type="checkbox" />
        <label for="vides">Montrer aussi les produits et les acheteurs sans achat</label>
      </p>
    </div>

    <template v-if="failure">
      <p role="alert" class="error">{{ failure }}</p>
      <CustomButton variant="white" @click="retry">Réessayer</CustomButton>
    </template>
    <!-- Reads out the new total when the subgroup changes (RGAA 7.5). -->
    <p role="status" class="total">
      {{
        summary
          ? `Total : ${priceText(summary.totals.amountCents)} €, ${kg(summary.totals.weightKg)}`
          : failure
            ? ''
            : 'Chargement...'
      }}
    </p>

    <template v-if="summary">
      <p v-if="hasUnknownWeight">Un produit sans poids connu compte pour 0 kg.</p>
      <p v-if="subgroupId">
        Les quantités et les cartons sont ceux de ce sous-groupe, pas de toute la commande.
      </p>
      <h2 id="telecharger">Télécharger</h2>
      <!-- `download`: the page stays open when the API refuses, instead of showing its raw answer. -->
      <ul class="files" aria-labelledby="telecharger">
        <li v-for="[file, label] in EXPORTS" :key="file">
          <a :href="exportUrl(id, file, subgroupId || undefined, showEmpty)" download>{{
            label
          }}</a>
        </li>
      </ul>
      <p>Si le téléchargement échoue, rechargez la page : elle dit pourquoi.</p>
      <h2 id="par-produit">Par produit</h2>
      <p v-if="!products.length">Aucun achat.</p>
      <!-- Focusable: a keyboard user can scroll the table. -->
      <div v-else class="scroll" tabindex="0" role="region" aria-labelledby="par-produit">
        <table>
          <caption>
            Quantités à commander, par produit
          </caption>
          <thead>
            <tr>
              <th scope="col">Produit</th>
              <th scope="col">Prix</th>
              <th scope="col">Quantité</th>
              <th scope="col">Cartons</th>
              <th scope="col">Poids</th>
              <th scope="col">Montant</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in products" :key="p.productId">
              <th scope="row">{{ p.name }}</th>
              <td>{{ priceText(p.priceCents) }} € ({{ p.unit }})</td>
              <td>{{ frenchDecimal(p.quantity) }}</td>
              <td>{{ p.packages ?? '' }}</td>
              <td>{{ kg(p.weightKg) }}</td>
              <td>{{ priceText(p.amountCents) }} €</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colspan="4">Total</th>
              <td>{{ kg(summary.totals.weightKg) }}</td>
              <td>{{ priceText(summary.totals.amountCents) }} €</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <h2 id="par-acheteur">Par acheteur</h2>
      <p v-if="!buyers.length">Aucun achat.</p>
      <div v-else class="scroll" tabindex="0" role="region" aria-labelledby="par-acheteur">
        <table>
          <caption>
            Produits, poids et montant de chaque acheteur
          </caption>
          <thead>
            <tr>
              <th scope="col">Acheteur</th>
              <th scope="col">Produits</th>
              <th scope="col">Poids</th>
              <th scope="col">Montant</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="b in buyers" :key="b.userId">
              <th scope="row">{{ b.firstName }} {{ b.lastName }}</th>
              <td>
                <ul v-if="b.lines.length">
                  <li v-for="l in b.lines" :key="l.productId">
                    {{ names.get(l.productId) }} : {{ frenchDecimal(l.quantity) }}, soit
                    {{ priceText(l.amountCents) }} €
                  </li>
                </ul>
                <template v-else>Aucun achat</template>
              </td>
              <td>{{ kg(b.weightKg) }}</td>
              <td>{{ priceText(b.amountCents) }} €</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colspan="2">Total</th>
              <td>{{ kg(summary.totals.weightKg) }}</td>
              <td>{{ priceText(summary.totals.amountCents) }} €</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </template>
  </div>
</template>

<style scoped>
  .content {
    width: 100%;
    max-width: 60rem;
    margin: 0 auto;
    overflow-wrap: anywhere;
  }

  .content :deep(.custom-button) {
    padding-inline: 1.5rem;
  }

  label {
    margin-inline: var(--space-1);
  }

  select {
    max-width: 100%;
    padding: 0.4rem;
    border-radius: 8px;
    font-size: 1rem;
  }

  .total {
    font-size: 1.2rem;
    font-weight: 600;
  }

  .total:empty {
    margin: 0;
  }

  /* A wide table scrolls inside its box, the page does not (RGAA 10.11). */
  .scroll {
    overflow-x: auto;
    overflow-wrap: normal;
  }

  table {
    width: 100%;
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
    vertical-align: top;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .files li {
    padding-block: var(--space-1);
  }

  a:not(.custom-button) {
    color: var(--color-primary);
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
