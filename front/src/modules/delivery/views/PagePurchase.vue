<script setup lang="ts">
  import { computed, nextTick, onMounted, reactive, ref } from 'vue'
  import { useRoute } from 'vue-router'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import RichText from '@/modules/basic/RichText.vue'
  import { apiErrorMessage, isNotFound } from '@/config/axios'
  import { useAuthStore } from '@/modules/auth/store'
  import {
    available,
    buysIn,
    countdown,
    lineCents,
    toThousandths,
    totalCents,
    type MyPurchaseDto,
  } from '../purchase'
  import { deliveryApi } from '../services/delivery.api'
  import { purchaseApi } from '../services/purchase.api'
  import {
    frenchDay,
    frenchDecimal,
    priceText,
    type DeliveryDetailDto,
    type DeliveryState,
    type ProductDto,
  } from '../types'

  // Inventory C6 (order, change, cancel) and C8 (what I ordered).
  const id = Number(useRoute().params.id)
  const auth = useAuthStore()

  const delivery = ref<DeliveryDetailDto | null>(null)
  const purchases = ref<MyPurchaseDto[]>([])
  const wanted = reactive<Record<number, string>>({})
  const errors = reactive<Record<number, string>>({})
  const loadFailure = ref('')
  const missing = ref(false)
  const failure = ref('')
  const status = ref('')
  const title = ref<HTMLElement>()
  // The fields are read only meanwhile: what is typed then would be lost.
  const isSaving = ref(false)

  const canOrder = computed(
    () => delivery.value?.state === 'OPEN' && buysIn(auth.user, delivery.value.networkId),
  )
  const CLOSED: Record<DeliveryState, string> = {
    PREPARATION: "Cette commande n'est pas encore ouverte.",
    OPEN: 'Seuls les acheteurs du réseau commandent.',
    ADMINS:
      'Cette commande est fermée aux acheteurs. Pour un changement, contactez votre référent.',
    FROZEN: 'Cette commande est gelée : vos achats ne changent plus.',
    TERMINATED: 'Cette commande est terminée.',
  }

  const savedOf = (productId: number) =>
    purchases.value.find((p) => p.productId === productId)?.quantity ?? '0'

  /** The purchases in the order of the products, with the price of each line (C8). */
  const lines = computed(() =>
    (delivery.value?.products ?? [])
      .map((product) => ({ product, quantity: savedOf(product.id) }))
      .filter((l) => Number(l.quantity) > 0),
  )
  const typedTotal = computed(() =>
    (delivery.value?.products ?? []).reduce(
      (sum, p) => sum + lineCents(p, toThousandths(wanted[p.id] || '0') ?? 0),
      0,
    ),
  )
  const isSoldOut = (p: ProductDto) => available(p, savedOf(p.id)) === 0

  function fill() {
    for (const p of delivery.value?.products ?? []) {
      const saved = savedOf(p.id)
      wanted[p.id] = Number(saved) ? frenchDecimal(saved) : ''
    }
  }

  async function load() {
    loadFailure.value = ''
    try {
      const [found, mine] = await Promise.all([deliveryApi.get(id), purchaseApi.mine(id)])
      purchases.value = mine
      delivery.value = found
      fill()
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

  /** The error of what is typed for a product; empty when it is right. */
  function check(p: ProductDto): string {
    const typed = toThousandths(wanted[p.id] || '0')
    if (typed === null) return 'Écrivez un nombre, avec 3 chiffres au plus après la virgule.'
    if (typed % toThousandths(p.quantum)!)
      return `Ce produit se commande par ${frenchDecimal(p.quantum)}.`
    return ''
  }

  async function save() {
    if (isSaving.value) return
    status.value = ''
    failure.value = ''
    const products = delivery.value!.products
    for (const p of products) errors[p.id] = check(p)
    const wrong = products.find((p) => errors[p.id])
    if (wrong) {
      await nextTick()
      document.getElementById(`quantite-${wrong.id}`)?.focus()
      return
    }
    const items = products
      .map((p) => ({ productId: p.id, quantity: (wanted[p.id] || '0').trim() }))
      // Only what changed: another purchase of the caller is never touched.
      .filter((i) => toThousandths(i.quantity) !== toThousandths(savedOf(i.productId)))
    if (!items.length) {
      status.value = 'Aucun changement à enregistrer.'
      return
    }
    isSaving.value = true
    try {
      const saved = await purchaseApi.saveMine(id, items)
      // What is left has changed, also by the purchases of the others.
      const fresh = await deliveryApi.get(id).catch(() => null)
      const before = new Map(products.map((p) => [p.id, available(p, savedOf(p.id))]))
      purchases.value = saved.filter((p) => Number(p.quantity) > 0)
      if (fresh) delivery.value = fresh
      // Not read again: what I could have has not changed, only my part of it.
      else
        for (const p of products) {
          const room = before.get(p.id) ?? null
          if (room !== null)
            p.remaining = ((room - toThousandths(savedOf(p.id))!) / 1000).toFixed(3)
        }
      fill()
      const reduced = saved
        .filter((p) => p.adjusted)
        .map((p) => {
          const name = products.find((x) => x.id === p.productId)?.name
          return `${name} (${frenchDecimal(p.quantity)})`
        })
      status.value = reduced.length
        ? `Achats enregistrés, mais il ne reste pas assez de : ${reduced.join(', ')}. La quantité gardée est entre parenthèses.`
        : purchases.value.length
          ? 'Achats enregistrés.'
          : 'Achats annulés.'
    } catch (e) {
      failure.value = apiErrorMessage(e, "Vos achats n'ont pas pu être enregistrés. Réessayez.", {
        400: 'Un produit a changé entre-temps. Rechargez la page, puis réessayez.',
        403: "Vous n'êtes plus acheteur de ce réseau.",
        404: "Cette commande n'existe plus, ou vous n'y avez plus accès.",
        DELIVERY_STATE: "Cette commande n'accepte plus d'achats. Rechargez la page.",
        NETWORK_INACTIVE: "Ce réseau est inactif : il n'accepte pas d'achats.",
      })
    } finally {
      isSaving.value = false
    }
    // The delivery closed meanwhile: the form is gone, and the focus with it.
    if (!canOrder.value) {
      await nextTick()
      title.value?.focus()
    }
  }
</script>

<template>
  <div class="content">
    <CustomButton variant="white" to="/mes-commandes">Retour à mes commandes</CustomButton>
    <h1 ref="title" tabindex="-1">{{ delivery?.name ?? 'Commande' }}</h1>

    <template v-if="loadFailure">
      <p role="alert" class="error">{{ loadFailure }}</p>
      <CustomButton v-if="!missing" variant="white" @click="retry">Réessayer</CustomButton>
    </template>
    <p v-else-if="!delivery" role="status">Chargement...</p>

    <template v-else>
      <ul class="facts">
        <li v-if="delivery.freezeDate && delivery.state === 'OPEN'">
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

      <template v-if="canOrder">
        <h2>Produits</h2>
        <p v-if="!delivery.products.length">Cette commande n'a pas encore de produit.</p>
        <form v-else novalidate @submit.prevent="save">
          <p>Écrivez une quantité par produit. Pour annuler un achat, effacez sa quantité.</p>
          <ul class="products">
            <li v-for="p in delivery.products" :key="p.id" class="product">
              <img
                v-if="p.imageUrl"
                :src="p.imageUrl"
                alt=""
                width="96"
                height="96"
                loading="lazy"
              />
              <div class="body">
                <h3>{{ p.name }}</h3>
                <p>{{ priceText(p.priceCents) }} € par unité ({{ p.unit }})</p>
                <RichText v-if="p.description" :html="p.description" />
                <p v-if="isSoldOut(p)"><strong>Épuisé</strong></p>
                <template v-else>
                  <p :id="`aide-${p.id}`" class="hint">
                    <template v-if="p.remaining !== null"
                      >Vous pouvez commander jusqu'à
                      {{ String(available(p, savedOf(p.id))! / 1000).replace('.', ',') }}.
                    </template>
                    <template v-if="Number(p.quantum) !== 1"
                      >Se commande par {{ frenchDecimal(p.quantum) }}.</template
                    >
                  </p>
                  <label :for="`quantite-${p.id}`"
                    >Quantité<span class="visually-hidden"> de {{ p.name }}</span></label
                  >
                  <input
                    :id="`quantite-${p.id}`"
                    v-model="wanted[p.id]"
                    type="text"
                    inputmode="decimal"
                    autocomplete="off"
                    :readonly="isSaving"
                    :aria-invalid="!!errors[p.id]"
                    :aria-describedby="`erreur-${p.id} aide-${p.id}`"
                  />
                  <p :id="`erreur-${p.id}`" class="error">{{ errors[p.id] }}</p>
                </template>
              </div>
            </li>
          </ul>
          <p class="total">
            Total : <strong>{{ priceText(typedTotal) }} €</strong>
          </p>
          <CustomButton variant="green" type="submit">Enregistrer mes achats</CustomButton>
        </form>
      </template>

      <!-- Out of the form: they must stay when the delivery closes during the save. -->
      <p role="status" class="done">{{ status }}</p>
      <p v-if="failure" role="alert" class="error">{{ failure }}</p>

      <template v-if="!canOrder">
        <p>{{ CLOSED[delivery.state] }}</p>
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

  .facts,
  .products {
    padding: 0;
    list-style: none;
  }

  .product {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-4);
    margin-bottom: var(--space-4);
    padding: var(--space-4) var(--space-6);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }

  .body {
    flex: 1 1 14rem;
    min-width: 0;
  }

  h3,
  .body p {
    margin-block: 0 var(--space-2);
  }

  label {
    margin-right: var(--space-2);
    font-weight: 600;
  }

  input {
    width: 6rem;
    padding: var(--space-2);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    font: inherit;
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

  .done:empty,
  .hint:empty,
  .error:empty {
    margin: 0;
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
