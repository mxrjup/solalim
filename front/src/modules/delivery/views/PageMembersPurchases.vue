<script setup lang="ts">
  import { computed, nextTick, onMounted, ref } from 'vue'
  import { useRoute } from 'vue-router'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage, isForbidden, isNotFound } from '@/config/axios'
  import { useAuthStore } from '@/modules/auth/store'
  import { can } from '@/modules/auth/permissions'
  import PurchaseForm from '../components/PurchaseForm.vue'
  import {
    savedMessage,
    toThousandths,
    totalCents,
    withNewPurchases,
    type MyPurchaseDto,
    type PurchaseGridDto,
    type PurchaseItem,
  } from '../purchase'
  import { deliveryApi } from '../services/delivery.api'
  import { purchaseApi } from '../services/purchase.api'
  import { frenchDecimal, isEditable, priceText, type DeliveryDetailDto } from '../types'

  // Inventory G9: the purchases of the members. The back limits a regulator to their own subgroups.
  const id = Number(useRoute().params.id)
  const auth = useAuthStore()

  const delivery = ref<DeliveryDetailDto | null>(null)
  const grid = ref<PurchaseGridDto | null>(null)
  const loadFailure = ref('')
  const refused = ref(false)
  const status = ref('')
  const editedId = ref<number | null>(null)
  const title = ref<HTMLElement>()
  const formTitle = ref<HTMLElement>()
  const form = ref<InstanceType<typeof PurchaseForm>>()
  const leaveDialog = ref<HTMLDialogElement>()
  let isWriting = false
  /** What waits for the answer of the dialog, and the button that asked for it. */
  let pending: { action: () => void; button: string } | null = null

  /** A regulator has no access to the page of the delivery. */
  const opensDelivery = computed(
    () =>
      !!delivery.value &&
      (can(auth.user, 'editNetwork', delivery.value.networkId) ||
        delivery.value.producer?.id === auth.user?.id),
  )
  const editable = computed(() => !!delivery.value && isEditable(delivery.value.state))
  const edited = computed(() => grid.value?.users.find((u) => u.id === editedId.value))
  const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`

  /** The purchases of each member, read once: the table asks for each cell. */
  const byUser = computed(() => {
    const map = new Map<number, MyPurchaseDto[]>()
    for (const { userId, productId, quantity } of grid.value?.quantities ?? [])
      map.set(userId, [...(map.get(userId) ?? []), { productId, quantity, adjusted: false }])
    return map
  })
  const purchasesOf = (userId: number) => byUser.value.get(userId) ?? []
  const cell = (userId: number, productId: number) => {
    const found = purchasesOf(userId).find((p) => p.productId === productId)
    return found ? frenchDecimal(found.quantity) : ''
  }
  const ordered = (productId: number) =>
    frenchDecimal(
      String(
        (grid.value?.quantities ?? [])
          .filter((q) => q.productId === productId)
          .reduce((sum, q) => sum + toThousandths(q.quantity)!, 0) / 1000,
      ),
    )
  const amount = (purchases: MyPurchaseDto[]) => totalCents(grid.value!, purchases)
  const total = computed(() =>
    (grid.value?.users ?? []).reduce((sum, u) => sum + amount(purchasesOf(u.id)), 0),
  )

  async function load() {
    loadFailure.value = ''
    try {
      const [found, purchases] = await Promise.all([deliveryApi.get(id), purchaseApi.grid(id)])
      grid.value = purchases
      delivery.value = found
    } catch (e) {
      loadFailure.value = apiErrorMessage(e, 'Impossible de charger les achats. Réessayez.', {
        403: 'Cette page est réservée à ceux qui gèrent la commande et aux régulateurs.',
        404: "Cette commande n'existe pas, ou vous n'y avez pas accès.",
      })
      refused.value = isNotFound(e) || isForbidden(e)
    }
  }
  onMounted(load)

  function retry() {
    title.value?.focus()
    return load()
  }

  /** Asks first when the typed purchases would be lost. */
  function leaveForm(button: string, action: () => void) {
    if (isWriting) return
    if (!form.value?.hasChanges()) return action()
    pending = { action, button }
    leaveDialog.value?.showModal()
  }

  function confirmLeave() {
    const action = pending?.action
    pending = null
    leaveDialog.value?.close()
    action?.()
  }

  /** « Continuer la saisie » or Escape: the focus goes back to the button (RGAA 7.3). */
  function onDialogClose() {
    if (pending) document.getElementById(pending.button)?.focus()
    pending = null
  }

  async function open(userId: number) {
    if (isWriting) return
    status.value = ''
    editedId.value = userId
    await nextTick()
    formTitle.value?.focus()
  }

  async function close() {
    const userId = editedId.value
    editedId.value = null
    await nextTick()
    document.getElementById(`modifier-${userId}`)?.focus()
  }

  async function write(items: PurchaseItem[]) {
    const user = edited.value!
    const { products } = grid.value!
    isWriting = true
    try {
      const saved = await purchaseApi.saveFor(id, user.id, items)
      const kept = saved.filter((p) => Number(p.quantity) > 0)
      // The members order meanwhile: everything is read again.
      grid.value = await purchaseApi.grid(id).catch(() => ({
        users: grid.value!.users,
        products: withNewPurchases(products, purchasesOf(user.id), kept),
        quantities: [
          ...grid.value!.quantities.filter((q) => q.userId !== user.id),
          ...kept.map(({ productId, quantity }) => ({ userId: user.id, productId, quantity })),
        ],
      }))
      status.value = `${fullName(user)} : ${savedMessage(products, saved)}`
      // Someone who left the network goes out of the table with their last purchase.
      if (!edited.value) {
        editedId.value = null
        await nextTick()
        title.value?.focus()
      }
    } finally {
      isWriting = false
    }
  }
</script>

<template>
  <div class="content">
    <CustomButton variant="white" :to="opensDelivery ? `/commandes/${id}` : '/mes-commandes'">
      {{ opensDelivery ? 'Retour à la commande' : 'Retour à mes commandes' }}
    </CustomButton>
    <h1 ref="title" tabindex="-1">Achats des membres</h1>

    <template v-if="loadFailure">
      <p role="alert" class="error">{{ loadFailure }}</p>
      <CustomButton v-if="!refused" variant="white" @click="retry">Réessayer</CustomButton>
    </template>
    <p v-else-if="!delivery || !grid" role="status">Chargement...</p>

    <template v-else>
      <p>
        Commande <strong>{{ delivery.name }}</strong>.
        <template v-if="!editable"
          >Elle est gelée ou terminée : ses achats ne changent plus.</template
        >
      </p>
      <p>
        <RouterLink :to="`/commandes/${id}/recapitulatif`">Voir le récapitulatif</RouterLink>
      </p>
      <p v-if="!grid.users.length">Aucun acheteur.</p>
      <p v-else-if="!grid.products.length">Cette commande n'a pas encore de produit.</p>
      <template v-else>
        <!-- Focusable: a keyboard user can scroll the table. -->
        <div class="scroll" tabindex="0" role="region" aria-label="Tableau des achats">
          <table>
            <caption>
              Quantités commandées par membre et par produit
            </caption>
            <thead>
              <tr>
                <th scope="col">Membre</th>
                <th v-for="p in grid.products" :key="p.id" scope="col">
                  {{ p.name }} ({{ p.unit }})
                </th>
                <th scope="col">Montant</th>
                <th v-if="editable" scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="u in grid.users" :key="u.id">
                <th scope="row">{{ fullName(u) }}</th>
                <td v-for="p in grid.products" :key="p.id">{{ cell(u.id, p.id) }}</td>
                <td>{{ priceText(amount(purchasesOf(u.id))) }} €</td>
                <td v-if="editable">
                  <CustomButton
                    :id="`modifier-${u.id}`"
                    variant="white"
                    :aria-label="`Modifier les achats de ${fullName(u)}`"
                    @click="
                      u.id === editedId
                        ? open(u.id)
                        : leaveForm(`modifier-${u.id}`, () => open(u.id))
                    "
                    >Modifier</CustomButton
                  >
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td v-for="p in grid.products" :key="p.id">{{ ordered(p.id) }}</td>
                <td>{{ priceText(total) }} €</td>
                <td v-if="editable"></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </template>
      <!-- Outside the branches above: it stays when the last buyer goes out of the table (RGAA 7.5). -->
      <p role="status" class="done">{{ status }}</p>

      <section v-if="editable && edited" aria-labelledby="achats-titre">
        <h2 id="achats-titre" ref="formTitle" tabindex="-1">Achats de {{ fullName(edited) }}</h2>
        <p>Pour retirer un achat, effacez sa quantité.</p>
        <PurchaseForm
          ref="form"
          :key="edited.id"
          :products="grid.products"
          :purchases="purchasesOf(edited.id)"
          submit-label="Enregistrer ses achats"
          :write="write"
          :error-messages="{
            403: 'Vous ne pouvez plus modifier les achats de cette commande.',
            404: 'Cette personne n\'est plus acheteuse du réseau, ou vous n\'y avez plus accès. Vous pouvez seulement retirer ses achats.',
          }"
          @status="status = $event"
        />
        <CustomButton
          id="fermer-achats"
          variant="white"
          class="close"
          @click="leaveForm('fermer-achats', close)"
          >Fermer</CustomButton
        >
        <dialog
          ref="leaveDialog"
          class="confirm"
          aria-labelledby="confirm-title"
          aria-describedby="confirm-text"
          @close="onDialogClose"
        >
          <h2 id="confirm-title">Abandonner les changements ?</h2>
          <p id="confirm-text">
            Les achats saisis pour {{ fullName(edited) }} ne sont pas enregistrés. Ils seront
            perdus.
          </p>
          <div class="actions">
            <CustomButton variant="white" @click="leaveDialog?.close()"
              >Continuer la saisie</CustomButton
            >
            <CustomButton variant="red" @click="confirmLeave"
              >Abandonner les changements</CustomButton
            >
          </div>
        </dialog>
      </section>
    </template>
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

  section {
    max-width: 48rem;
  }

  /* A wide table scrolls inside its box, the page does not (RGAA 10.11). */
  .scroll {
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

  a:not(.custom-button) {
    color: var(--color-primary);
  }

  .close {
    margin-top: var(--space-4);
  }

  .confirm {
    border: none;
    border-radius: 1rem;
    padding: 1.5rem;
    max-width: min(32rem, 100% - 2rem);
  }

  .confirm::backdrop {
    background: rgba(0, 0, 0, 0.5);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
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
