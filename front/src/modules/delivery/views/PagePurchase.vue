<script setup lang="ts">
  import { computed, nextTick, onMounted, ref } from 'vue'
  import { useRoute } from 'vue-router'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import RichText from '@/modules/basic/RichText.vue'
  import { apiErrorMessage, isNotFound } from '@/config/axios'
  import { useAuthStore } from '@/modules/auth/store'
  import {
    buysIn,
    countdown,
    lineCents,
    savedMessage,
    savedQuantity,
    toThousandths,
    totalCents,
    withNewPurchases,
    type MyPurchaseDto,
    type PurchaseItem,
  } from '../purchase'
  import LeaveDialog from '../components/LeaveDialog.vue'
  import PurchaseForm from '../components/PurchaseForm.vue'
  import { deliveryApi } from '../services/delivery.api'
  import { purchaseApi } from '../services/purchase.api'
  import {
    frenchDay,
    frenchDecimal,
    priceText,
    type DeliveryDetailDto,
    type DeliveryState,
  } from '../types'

  // Inventory C6 (order, change, cancel) and C8 (what I ordered).
  const id = Number(useRoute().params.id)
  const auth = useAuthStore()

  const delivery = ref<DeliveryDetailDto | null>(null)
  const purchases = ref<MyPurchaseDto[]>([])
  const loadFailure = ref('')
  const missing = ref(false)
  const status = ref('')
  const title = ref<HTMLElement>()
  const form = ref<InstanceType<typeof PurchaseForm>>()

  const canOrder = computed(
    () => delivery.value?.state === 'OPEN' && buysIn(auth.user, delivery.value.networkId),
  )
  /** The API gives a delivery in preparation only to those who manage it (G8). */
  const isPreview = computed(() => delivery.value?.state === 'PREPARATION')
  const CLOSED: Record<DeliveryState, string> = {
    PREPARATION:
      "Prévisualisation : cette commande n'est pas encore ouverte. Les acheteurs verront ces produits, avec un champ pour la quantité.",
    OPEN: 'Seuls les acheteurs du réseau commandent.',
    ADMINS:
      'Cette commande est fermée aux acheteurs. Pour un changement, contactez votre référent.',
    FROZEN: 'Cette commande est gelée : vos achats ne changent plus.',
    TERMINATED: 'Cette commande est terminée.',
  }

  /** The purchases in the order of the products, with the price of each line (C8). */
  const lines = computed(() =>
    (delivery.value?.products ?? [])
      .map((product) => ({ product, quantity: savedQuantity(purchases.value, product.id) }))
      .filter((l) => Number(l.quantity) > 0),
  )

  async function load() {
    loadFailure.value = ''
    try {
      const [found, mine] = await Promise.all([deliveryApi.get(id), purchaseApi.mine(id)])
      purchases.value = mine
      delivery.value = found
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

  async function write(items: PurchaseItem[]) {
    const products = delivery.value!.products
    const saved = await purchaseApi.saveMine(id, items)
    const kept = saved.filter((p) => Number(p.quantity) > 0)
    // What is left has changed, also by the purchases of the others.
    const fresh = await deliveryApi.get(id).catch(() => null)
    if (fresh) delivery.value = fresh
    else delivery.value!.products = withNewPurchases(products, purchases.value, kept)
    purchases.value = kept
    status.value = savedMessage(products, saved)
    // The delivery closed meanwhile: the form is gone, and the focus with it.
    if (!canOrder.value) {
      await nextTick()
      title.value?.focus()
    }
  }
</script>

<template>
  <div class="content">
    <CustomButton v-if="isPreview" variant="white" :to="`/commandes/${id}`"
      >Retour à la gestion de la commande</CustomButton
    >
    <CustomButton v-else variant="white" to="/mes-commandes">Retour à mes commandes</CustomButton>
    <h1 ref="title" tabindex="-1">{{ delivery?.name ?? 'Commande' }}</h1>

    <template v-if="loadFailure">
      <p role="alert" class="error">{{ loadFailure }}</p>
      <CustomButton v-if="!missing" variant="white" @click="retry">Réessayer</CustomButton>
    </template>
    <p v-else-if="!delivery" role="status">Chargement...</p>

    <template v-else>
      <ul class="facts">
        <li v-if="delivery.freezeDate && (isPreview || delivery.state === 'OPEN')">
          Commander au plus tard le {{ frenchDay(delivery.freezeDate)
          }}<strong v-if="countdown(delivery.freezeDate)">
            ({{ countdown(delivery.freezeDate) }})</strong
          >
        </li>
        <li v-if="delivery.distributionDate">
          Distribution le {{ frenchDay(delivery.distributionDate) }}
        </li>
        <li v-if="delivery.producer">
          Producteur :
          <RouterLink :to="`/producteurs/${delivery.producer.id}`"
            >{{ delivery.producer.firstName }} {{ delivery.producer.lastName }}</RouterLink
          >
        </li>
      </ul>
      <RichText v-if="delivery.description" :html="delivery.description" />

      <p v-if="!canOrder">{{ CLOSED[delivery.state] }}</p>
      <template v-if="canOrder || isPreview">
        <h2>Produits</h2>
        <p v-if="!delivery.products.length">Cette commande n'a pas encore de produit.</p>
        <template v-else>
          <p v-if="canOrder">
            Écrivez une quantité par produit. Pour annuler un achat, effacez sa quantité.
          </p>
          <PurchaseForm
            ref="form"
            :products="delivery.products"
            :purchases="isPreview ? [] : purchases"
            :preview="isPreview"
            submit-label="Enregistrer mes achats"
            :write="write"
            :error-messages="{
              403: 'Vous n\'êtes plus acheteur de ce réseau.',
              404: 'Cette commande n\'existe plus, ou vous n\'y avez plus accès.',
            }"
            @status="status = $event"
          />
          <LeaveDialog v-if="canOrder" :has-changes="() => !!form?.hasChanges()">
            Les quantités saisies ne sont pas enregistrées. Elles seront perdues.
          </LeaveDialog>
        </template>
      </template>

      <!-- Out of the form: it must stay when the delivery closes during the save. -->
      <p role="status" class="done">{{ status }}</p>

      <template v-if="!canOrder && (!isPreview || lines.length)">
        <h2>Mes achats</h2>
        <p v-if="!lines.length">Vous n'avez rien commandé.</p>
        <div v-else class="scroll" tabindex="0" role="region" aria-label="Tableau de mes achats">
          <table>
            <caption>
              Achats de la commande «
              {{
                delivery.name
              }}
              »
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
              <tr v-for="{ product, quantity } in lines" :key="product.id">
                <th scope="row">{{ product.name }}</th>
                <td>{{ priceText(product.priceCents) }} € ({{ product.unit }})</td>
                <td>{{ frenchDecimal(quantity) }}</td>
                <td>{{ priceText(lineCents(product, toThousandths(quantity)!)) }} €</td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colspan="3">Total</th>
                <td>{{ priceText(totalCents(delivery, purchases)) }} €</td>
              </tr>
            </tfoot>
          </table>
        </div>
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

  .facts {
    padding: 0;
    list-style: none;
  }

  .scroll {
    overflow-x: auto;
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
  }

  a {
    color: var(--color-primary);
  }

  .done {
    font-weight: 600;
  }

  .done:empty {
    margin: 0;
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
