<script setup lang="ts">
  import { onMounted, ref } from 'vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage } from '@/config/axios'
  import type { PurchaseHistoryDto } from '../history'
  import { historyApi } from '../services/history.api'
  import { STATE_LABELS, frenchDay, frenchDecimal, priceText } from '../types'

  // Inventory C9: all my purchases, by network then by delivery, with totals.
  const history = ref<PurchaseHistoryDto | null>(null)
  const failure = ref('')
  const title = ref<HTMLElement>()

  async function load() {
    failure.value = ''
    try {
      history.value = await historyApi.mine()
    } catch (e) {
      failure.value = apiErrorMessage(e, 'Impossible de charger vos achats. Réessayez.')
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
    <h1 ref="title" tabindex="-1">Historique de mes achats</h1>
    <template v-if="failure">
      <p role="alert" class="error">{{ failure }}</p>
      <CustomButton variant="white" @click="retry">Réessayer</CustomButton>
    </template>
    <p v-else-if="!history" role="status">Chargement...</p>
    <p v-else-if="!history.networks.length">
      Vous n'avez encore rien commandé.
      <RouterLink to="/mes-commandes">Voir les commandes en cours</RouterLink>
    </p>
    <template v-else>
      <p class="total">
        Total de tous mes achats, commandes en cours comprises :
        <strong>{{ priceText(history.totalCents) }} €</strong>
      </p>
      <section v-for="n in history.networks" :key="n.id" :aria-labelledby="`reseau-${n.id}`">
        <h2 :id="`reseau-${n.id}`">{{ n.name }}</h2>
        <p>Total dans ce réseau : {{ priceText(n.totalCents) }} €</p>
        <template v-for="d in n.deliveries" :key="d.id">
          <h3 :id="`commande-${d.id}`">{{ d.name }}</h3>
          <p :id="`etat-${d.id}`">
            {{ STATE_LABELS[d.state]
            }}<template v-if="d.distributionDate"
              >, distribution le {{ frenchDay(d.distributionDate) }}</template
            >
          </p>
          <!-- Scrolls alone on a small screen, also with the keyboard. -->
          <!-- Two deliveries can have the same name: the network and the date make the region unique. -->
          <div
            class="scroll"
            tabindex="0"
            role="region"
            :aria-labelledby="`commande-${d.id} etat-${d.id} reseau-${n.id}`"
          >
            <table>
              <caption class="visually-hidden">
                Achats de la commande «
                {{
                  d.name
                }}
                »,
                {{
                  n.name
                }}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Produit</th>
                  <th scope="col">Prix</th>
                  <th scope="col">Quantité</th>
                  <th scope="col">Montant</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in d.items" :key="item.productId">
                  <th scope="row">{{ item.name }}</th>
                  <td>{{ priceText(item.priceCents) }} € ({{ item.unit }})</td>
                  <td>{{ frenchDecimal(item.quantity) }}</td>
                  <td>{{ priceText(item.totalCents) }} €</td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colspan="3">Total</th>
                  <td>{{ priceText(d.totalCents) }} €</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </template>
      </section>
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

  .total {
    font-size: 1.2rem;
  }

  .scroll {
    overflow-x: auto;
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  th,
  td {
    padding: var(--space-2);
    border-bottom: 1px solid var(--color-border);
    text-align: left;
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
