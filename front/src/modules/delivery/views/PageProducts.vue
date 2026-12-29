<script setup lang="ts">
  import { computed, nextTick, onMounted, reactive, ref } from 'vue'
  import { useRoute } from 'vue-router'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import RichText from '@/modules/basic/RichText.vue'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'
  import RichTextEditor from '@/modules/form/RichTextEditor.vue'
  import { apiErrorMessage, isNotFound } from '@/config/axios'
  import { useAuthStore } from '@/modules/auth/store'
  import { networkApi } from '@/modules/network/services/network.api'
  import type { NetworkResponseDto } from '@/modules/network/types/NetworkResponseDto'
  import { mayChangeDelivery } from '../rights'
  import { deliveryApi } from '../services/delivery.api'
  import { productApi } from '../services/product.api'
  import { squareImage } from '../squareImage'
  import {
    frenchDecimal,
    isEditable,
    priceText,
    toCents,
    type DeliveryDto,
    type ProductDto,
  } from '../types'

  // Inventory G6 and P3: the products of a delivery (order, fields, picture, removal).
  const id = Number(useRoute().params.id)
  const auth = useAuthStore()

  const delivery = ref<DeliveryDto | null>(null)
  const network = ref<NetworkResponseDto | null>(null)
  const products = ref<ProductDto[]>([])
  const loadFailure = ref('')
  const missing = ref(false)
  const failure = ref('')
  const status = ref('')

  const EMPTY = {
    name: '',
    price: '',
    unit: '',
    packageQuantity: '',
    quota: '',
    quantum: '1',
    unitWeight: '',
    description: '',
  }
  const form = reactive({ ...EMPTY })
  const picture = ref<File | null>(null)
  const edited = ref<ProductDto | null>(null)
  // A new key gives a new form: no old error, no old file.
  const formKey = ref(0)
  // Not `disabled` on the buttons: the keyboard focus would be lost (RGAA 12.8).
  let isBusy = false
  const BUSY = 'Une autre action est en cours. Attendez, puis réessayez.'

  const toDelete = ref<ProductDto | null>(null)
  const formBox = ref<HTMLElement>()
  const listTitle = ref<HTMLElement>()
  const confirmDialog = ref<HTMLDialogElement>()
  let openedFrom: HTMLElement | null = null

  const editable = computed(
    () =>
      !!delivery.value &&
      !!network.value &&
      isEditable(delivery.value.state) &&
      mayChangeDelivery(auth.user, delivery.value, network.value),
  )

  const ERRORS = {
    DELIVERY_STATE: 'La commande a changé entre-temps. Rechargez la page, puis réessayez.',
    PRODUCT_HAS_PURCHASES: 'Ce produit a des achats : il ne peut pas être supprimé.',
    404: "Ce produit n'existe plus. Rechargez la page.",
  }

  async function load() {
    loadFailure.value = ''
    missing.value = false
    try {
      const found = await deliveryApi.get(id)
      network.value = await networkApi.getOne(found.networkId)
      products.value = found.products
      delivery.value = found
    } catch (e) {
      missing.value = isNotFound(e)
      loadFailure.value = apiErrorMessage(e, 'Impossible de charger les produits. Réessayez.', {
        404: "Cette commande n'existe pas, ou vous n'y avez pas accès.",
      })
    }
  }
  onMounted(load)

  const decimal = (value: string | null) => (value === null ? '' : frenchDecimal(value))

  /** A product as the form shows it. */
  const formOf = (product: ProductDto): typeof EMPTY => ({
    name: product.name,
    price: priceText(product.priceCents),
    unit: product.unit,
    packageQuantity: decimal(product.packageQuantity),
    quota: decimal(product.quota),
    quantum: decimal(product.quantum),
    unitWeight: decimal(product.unitWeight),
    description: product.description,
  })

  function openForm(product: ProductDto | null) {
    edited.value = product
    picture.value = null
    Object.assign(form, product ? formOf(product) : EMPTY)
    formKey.value++
  }

  function clearMessages() {
    status.value = ''
    failure.value = ''
  }

  /** The form of a call in progress stays: its error must have a place to show. */
  function free() {
    clearMessages()
    if (isBusy) failure.value = BUSY
    return !isBusy
  }

  async function edit(product: ProductDto) {
    if (!free()) return
    openForm(product)
    await nextTick()
    formBox.value?.querySelector('input')?.focus()
  }

  async function cancelEdit() {
    if (!free()) return
    const productId = edited.value?.id
    openForm(null)
    await nextTick()
    document.getElementById(`modifier-${productId}`)?.focus()
  }

  /** Puts a saved product in the list, at its place or at the end. */
  function keep(saved: ProductDto) {
    products.value = products.value.some((p) => p.id === saved.id)
      ? products.value.map((p) => (p.id === saved.id ? saved : p))
      : [...products.value, saved]
  }

  async function save() {
    if (isBusy) throw new Error(BUSY)
    clearMessages()
    const priceCents = toCents(form.price)
    if (priceCents === null)
      throw new Error('Prix : montant attendu, avec 2 chiffres au plus après la virgule.')
    isBusy = true
    try {
      // The picture is read first: a file the browser cannot read must not leave a product half saved.
      const image = picture.value && (await squareImage(picture.value).catch(() => null))
      if (picture.value && !image)
        throw new Error("Image : ce fichier n'est pas une image lisible. Choisissez-en une autre.")
      const shown = edited.value && formOf(edited.value)
      const changed = (field: keyof typeof EMPTY) => !shown || form[field].trim() !== shown[field]
      // Only what changed: an old quota sent again would cut purchases made since (#434), a unit sent
      // again would replace a weight typed by hand, and an old weight would hide the one of a new unit.
      const body = {
        ...(changed('name') && { name: form.name }),
        ...(changed('price') && { priceCents }),
        ...(changed('packageQuantity') && { packageQuantity: form.packageQuantity.trim() || null }),
        ...(changed('quota') && { quota: form.quota.trim() || null }),
        ...(changed('quantum') && { quantum: form.quantum.trim() || '1' }),
        ...(changed('unit') && { unit: form.unit }),
        // A new product without weight: the back reads it in the unit.
        ...((shown ? changed('unitWeight') : form.unitWeight.trim()) && {
          unitWeight: form.unitWeight.trim() || null,
        }),
        ...(changed('description') && { description: form.description }),
      }
      const isNew = !edited.value
      let saved: ProductDto
      try {
        saved = edited.value
          ? await productApi.update(edited.value.id, body)
          : await productApi.create(id, body)
      } catch (e) {
        throw new Error(
          apiErrorMessage(e, "Le produit n'a pas pu être enregistré. Réessayez.", {
            ...ERRORS,
            PRODUCT_HAS_PURCHASES:
              'Ce produit a des achats : sa fraction commandable ne peut pas changer.',
            404: isNew ? "Cette commande n'existe plus, ou vous n'y avez plus accès." : ERRORS[404],
            413: 'Description : 20 000 caractères au plus, mise en forme comprise.',
          }),
        )
      }
      keep(saved)
      if (image) {
        try {
          keep(await productApi.setImage(saved.id, image))
        } catch (e) {
          // The product exists: sending the form again must change it, not create a second one.
          edited.value = saved
          // As the back wrote it: else the next « Enregistrer » would see a change and erase the weight.
          Object.assign(form, formOf(saved))
          throw new Error(
            `Le produit est enregistré, mais pas son image. ${apiErrorMessage(e, 'Réessayez.', ERRORS)}`,
          )
        }
      }
      status.value = `Produit « ${saved.name} » ${isNew ? 'ajouté' : 'enregistré'}.`
      openForm(null)
      listTitle.value?.focus()
    } finally {
      isBusy = false
    }
  }

  async function move(index: number, step: -1 | 1) {
    if (!free()) return
    const ids = products.value.map((p) => p.id)
    const moved = products.value[index]!
    ids.splice(index, 1)
    ids.splice(index + step, 0, moved.id)
    isBusy = true
    try {
      products.value = await productApi.order(id, ids)
    } catch (e) {
      failure.value = apiErrorMessage(e, "L'ordre n'a pas pu être changé. Réessayez.", {
        ...ERRORS,
        400: 'La liste a changé entre-temps. Rechargez la page, puis réessayez.',
      })
      return
    } finally {
      isBusy = false
    }
    status.value = `Produit « ${moved.name} » : place ${index + step + 1} sur ${ids.length}.`
    // The line moved in the page: its button has lost the focus, or is gone at the end of the list.
    await nextTick()
    const [used, other] = step < 0 ? ['monter', 'descendre'] : ['descendre', 'monter']
    const button = (name: string) => document.getElementById(`${name}-${moved.id}`)
    ;(button(used!) ?? button(other!))?.focus()
  }

  // The clicked button, not document.activeElement: Safari does not focus a clicked button.
  function askDelete(product: ProductDto, event: MouseEvent) {
    openedFrom = event.currentTarget as HTMLElement
    toDelete.value = product
    confirmDialog.value?.showModal()
  }

  async function remove() {
    const product = toDelete.value
    confirmDialog.value?.close()
    if (!product || !free()) return
    isBusy = true
    try {
      await productApi.remove(product.id)
    } catch (e) {
      failure.value = apiErrorMessage(e, "Le produit n'a pas pu être supprimé. Réessayez.", ERRORS)
      return
    } finally {
      isBusy = false
    }
    products.value = products.value.filter((p) => p.id !== product.id)
    if (edited.value?.id === product.id) openForm(null)
    status.value = `Produit « ${product.name} » supprimé.`
    listTitle.value?.focus()
  }

  /** The facts of a product that are filled. */
  const factsOf = (p: ProductDto) =>
    [
      p.packageQuantity && `Carton de ${frenchDecimal(p.packageQuantity)}`,
      p.quota
        ? `Quota : ${frenchDecimal(p.quota)}, reste ${frenchDecimal(p.remaining ?? p.quota)}`
        : 'Sans quota',
      Number(p.quantum) !== 1 && `Se commande par ${frenchDecimal(p.quantum)}`,
      p.unitWeight && `Poids : ${frenchDecimal(p.unitWeight)} kg`,
    ].filter(Boolean)
</script>

<template>
  <div class="content">
    <CustomButton variant="white" :to="`/commandes/${id}`">Retour à la commande</CustomButton>
    <h1>Produits de la commande</h1>

    <template v-if="loadFailure">
      <p role="alert" class="error">{{ loadFailure }}</p>
      <CustomButton v-if="!missing" variant="white" @click="load">Réessayer</CustomButton>
    </template>
    <p v-else-if="!delivery || !network" role="status">Chargement...</p>

    <template v-else>
      <p>
        <strong>{{ delivery.name }}</strong>, {{ network.name }}
      </p>
      <p v-if="!editable">
        {{
          isEditable(delivery.state)
            ? 'Seuls le producteur de la commande et ceux qui gèrent le réseau changent les produits.'
            : 'Une commande gelée ou terminée ne se modifie plus.'
        }}
      </p>

      <h2 ref="listTitle" tabindex="-1">Liste des produits</h2>
      <p role="status" class="done">{{ status }}</p>
      <p v-if="failure" role="alert" class="error">{{ failure }}</p>
      <p v-if="editable">
        <RouterLink :to="`/commandes/${id}/importer`"
          >Importer des produits d'une autre commande</RouterLink
        >
      </p>
      <p v-if="!products.length">Aucun produit.</p>
      <ol v-else class="products">
        <li v-for="(p, index) in products" :key="p.id" class="product">
          <img v-if="p.imageUrl" :src="p.imageUrl" alt="" width="96" height="96" loading="lazy" />
          <div class="body">
            <h3>{{ p.name }}</h3>
            <p class="price">{{ priceText(p.priceCents) }} € par unité ({{ p.unit }})</p>
            <ul class="facts">
              <li v-for="fact in factsOf(p)" :key="String(fact)">{{ fact }}</li>
            </ul>
            <RichText v-if="p.description" :html="p.description" />
            <div v-if="editable" class="actions">
              <CustomButton
                v-if="index > 0"
                :id="`monter-${p.id}`"
                variant="white"
                :aria-label="`Monter ${p.name}`"
                @click="move(index, -1)"
                >Monter</CustomButton
              >
              <CustomButton
                v-if="index < products.length - 1"
                :id="`descendre-${p.id}`"
                variant="white"
                :aria-label="`Descendre ${p.name}`"
                @click="move(index, 1)"
                >Descendre</CustomButton
              >
              <CustomButton
                :id="`modifier-${p.id}`"
                variant="white"
                :aria-label="`Modifier ${p.name}`"
                @click="edit(p)"
                >Modifier</CustomButton
              >
              <CustomButton
                variant="red"
                :aria-label="`Supprimer ${p.name}`"
                @click="askDelete(p, $event)"
                >Supprimer</CustomButton
              >
            </div>
          </div>
        </li>
      </ol>

      <div v-if="editable" ref="formBox">
        <BaseForm
          :key="formKey"
          :title="edited ? `Modifier « ${edited.name} »` : 'Ajouter un produit'"
          :submit-label="edited ? 'Enregistrer' : 'Ajouter'"
          :action="save"
        >
          <ElementForm v-model="form.name" title="Nom (100 caractères au plus)" obligatory />
          <ElementForm v-model="form.price" title="Prix (en euros, exemple : 2,50)" obligatory />
          <ElementForm
            v-model="form.unit"
            title="Unité (exemples : kg, 500 g, 75 cl, pièce)"
            obligatory
          />
          <ElementForm v-model="form.packageQuantity" title="Quantité par carton (facultatif)" />
          <ElementForm v-model="form.quota" title="Quota (facultatif, vide = sans limite)" />
          <ElementForm
            v-model="form.quantum"
            title="Fraction commandable (exemple : 0,5 pour une demi-unité)"
          />
          <ElementForm
            v-model="form.unitWeight"
            title="Poids d'une unité en kg (facultatif, recalculé si l'unité change)"
          />
          <ElementForm
            title="Image (facultatif, JPEG, PNG ou WebP)"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            @file-change="picture = $event"
          />
          <RichTextEditor v-model="form.description" title="Description" />
          <CustomButton v-if="edited" variant="white" @click="cancelEdit">Annuler</CustomButton>
        </BaseForm>
      </div>
    </template>

    <dialog
      ref="confirmDialog"
      class="confirm"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-text"
      @close="openedFrom?.isConnected && openedFrom.focus()"
    >
      <h2 id="confirm-title">Supprimer le produit « {{ toDelete?.name }} » ?</h2>
      <p id="confirm-text">Cette action est définitive.</p>
      <div class="actions">
        <CustomButton variant="white" @click="confirmDialog?.close()">Annuler</CustomButton>
        <CustomButton variant="red" @click="remove">Supprimer définitivement</CustomButton>
      </div>
    </dialog>
  </div>
</template>

<style scoped>
  .content {
    width: 100%;
    max-width: 48rem;
    margin: 0 auto;
  }

  .content :deep(.custom-button) {
    padding-inline: 1.5rem;
  }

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
    overflow-wrap: anywhere;
  }

  .body {
    flex: 1 1 14rem;
    min-width: 0;
  }

  h3,
  .price {
    margin: 0;
  }

  .facts,
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    margin-block: var(--space-2);
    padding: 0;
    list-style: none;
  }

  .confirm {
    max-width: min(32rem, 100% - 2rem);
    padding: 1.5rem;
    border: none;
    border-radius: 1rem;
  }

  .confirm::backdrop {
    background: rgba(0, 0, 0, 0.5);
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
