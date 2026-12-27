<script setup lang="ts">
  import { computed, nextTick, reactive, ref } from 'vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import RichText from '@/modules/basic/RichText.vue'
  import { apiErrorMessage } from '@/config/axios'
  import {
    available,
    lineCents,
    savedQuantity,
    toThousandths,
    type MyPurchaseDto,
    type PurchaseItem,
  } from '../purchase'
  import { frenchDecimal, priceText, type ProductDto } from '../types'

  /** The quantities of one buyer. `write` sends them, then gives the new `products` and `purchases`. */
  const props = defineProps<{
    products: ProductDto[]
    purchases: MyPurchaseDto[]
    submitLabel: string
    write: (items: PurchaseItem[]) => Promise<void>
    errorMessages: Record<number | string, string>
    /** Shows the products as a buyer will see them, with nothing to fill in. */
    preview?: boolean
  }>()
  /** Shown by the page: the form can go away with the end of the orders. */
  const emit = defineEmits<{ (e: 'status', text: string): void }>()

  const wanted = reactive<Record<number, string>>({})
  const errors = reactive<Record<number, string>>({})
  const failure = ref('')
  // The fields are read only meanwhile: what is typed then would be lost.
  const isSaving = ref(false)

  const savedOf = (productId: number) => savedQuantity(props.purchases, productId)
  const typedTotal = computed(() =>
    props.products.reduce(
      (sum, p) => sum + lineCents(p, toThousandths(wanted[p.id] || '0') ?? 0),
      0,
    ),
  )
  const isSoldOut = (p: ProductDto) => available(p, savedOf(p.id)) === 0

  function fill() {
    for (const p of props.products) {
      const saved = savedOf(p.id)
      wanted[p.id] = Number(saved) ? frenchDecimal(saved) : ''
    }
  }
  fill()

  const isChanged = (p: ProductDto) =>
    toThousandths(wanted[p.id] || '0') !== toThousandths(savedOf(p.id))
  let saving: Promise<void> | undefined
  /** For the page: true while something typed is not saved, and the end of the save in progress. */
  defineExpose({ hasChanges: () => props.products.some(isChanged), saved: () => saving })

  /** The error of what is typed for a product; empty when it is right. */
  function check(p: ProductDto): string {
    const typed = toThousandths(wanted[p.id] || '0')
    if (typed === null) return 'Écrivez un nombre, avec 3 chiffres au plus après la virgule.'
    if (typed % toThousandths(p.quantum)!)
      return `Ce produit se commande par ${frenchDecimal(p.quantum)}.`
    return ''
  }

  function submit() {
    if (!isSaving.value) saving = save()
  }

  async function save() {
    emit('status', '')
    failure.value = ''
    for (const p of props.products) errors[p.id] = check(p)
    const wrong = props.products.find((p) => errors[p.id])
    if (wrong) {
      await nextTick()
      document.getElementById(`quantite-${wrong.id}`)?.focus()
      return
    }
    const items = props.products
      // Only what changed: another purchase of the buyer is never touched.
      .filter(isChanged)
      .map((p) => ({ productId: p.id, quantity: (wanted[p.id] || '0').trim() }))
    if (!items.length) {
      emit('status', 'Aucun changement à enregistrer.')
      return
    }
    isSaving.value = true
    try {
      await props.write(items)
      await nextTick()
      fill()
    } catch (e) {
      failure.value = apiErrorMessage(e, "Les achats n'ont pas pu être enregistrés. Réessayez.", {
        400: 'Un produit a changé entre-temps. Rechargez la page, puis réessayez.',
        DELIVERY_STATE: "Cette commande n'accepte plus d'achats. Rechargez la page.",
        NETWORK_INACTIVE: "Ce réseau est inactif : il n'accepte pas d'achats.",
        ...props.errorMessages,
      })
    } finally {
      isSaving.value = false
    }
  }
</script>

<template>
  <component :is="preview ? 'div' : 'form'" :novalidate="!preview" @submit.prevent="submit">
    <ul class="products">
      <li v-for="p in products" :key="p.id" class="product">
        <img v-if="p.imageUrl" :src="p.imageUrl" alt="" width="96" height="96" loading="lazy" />
        <div class="body">
          <h3>{{ p.name }}</h3>
          <p>{{ priceText(p.priceCents) }} € par unité ({{ p.unit }})</p>
          <RichText v-if="p.description" :html="p.description" />
          <p v-if="isSoldOut(p)"><strong>Épuisé</strong></p>
          <template v-else>
            <p :id="`aide-${p.id}`" class="hint">
              <template v-if="p.remaining !== null"
                >Quantité maximale :
                {{ String(available(p, savedOf(p.id))! / 1000).replace('.', ',') }}.
              </template>
              <template v-if="Number(p.quantum) !== 1"
                >Se commande par {{ frenchDecimal(p.quantum) }}.</template
              >
            </p>
            <template v-if="!preview">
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
          </template>
        </div>
      </li>
    </ul>
    <template v-if="!preview">
      <p class="total">
        Total : <strong>{{ priceText(typedTotal) }} €</strong>
      </p>
      <CustomButton variant="green" type="submit">{{ submitLabel }}</CustomButton>
      <p v-if="failure" role="alert" class="error">{{ failure }}</p>
    </template>
  </component>
</template>

<style scoped>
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

  .hint:empty,
  .error:empty {
    margin: 0;
  }
</style>
