<script setup lang="ts">
  import { computed, onMounted, reactive, ref } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'
  import RichTextEditor from '@/modules/form/RichTextEditor.vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import RichText from '@/modules/basic/RichText.vue'
  import { apiErrorMessage, isNotFound } from '@/config/axios'
  import { useAuthStore } from '@/modules/auth/store'
  import { memberApi } from '@/modules/network/services/member.api'
  import { networkApi } from '@/modules/network/services/network.api'
  import type { NetworkResponseDto } from '@/modules/network/types/NetworkResponseDto'
  import { producerApi } from '@/modules/producer/services/producer.api'
  import CopyDelivery from '../components/CopyDelivery.vue'
  import { countdown } from '../purchase'
  import { managesNetwork, mayChangeDelivery } from '../rights'
  import { deliveryApi } from '../services/delivery.api'
  import {
    PRODUCER_NEXT,
    STATE_LABELS,
    frenchDay,
    isEditable,
    type DeliveryDto,
    type DeliveryState,
  } from '../types'

  // Inventory G6 (the products have their own page), G7, G8, P3 and P4.
  const id = Number(useRoute().params.id)
  const router = useRouter()
  const auth = useAuthStore()

  type Producer = NonNullable<DeliveryDto['producer']>
  const delivery = ref<DeliveryDto | null>(null)
  const network = ref<NetworkResponseDto | null>(null)
  const producers = ref<Producer[]>([])
  const form = reactive({
    name: '',
    producerId: null as number | null,
    freezeDate: '',
    distributionDate: '',
    description: '',
  })
  // The form as last loaded or saved: tells whether a change is not saved yet.
  let stored = ''
  const wantedState = ref<DeliveryState>('PREPARATION')
  // Not `disabled` on the buttons: the keyboard focus would be lost (RGAA 12.8).
  let isBusy = false
  const BUSY = 'Une autre action est en cours. Attendez, puis réessayez.'
  const loadFailure = ref('')
  const missing = ref(false)
  const failure = ref('')
  const done = ref('')
  const confirmDialog = ref<HTMLDialogElement>()
  // A new key makes the editor read the text again.
  const editorKey = ref(0)
  const infos = ref<{ $el: HTMLFormElement }>()
  const stateTitle = ref<HTMLElement>()
  const deleteButton = ref<{ $el: HTMLElement }>()

  const manages = computed(() => !!network.value && managesNetwork(auth.user, network.value))
  // Anyone in the network may read an open delivery: this page is for those who change it.
  const mayChange = computed(
    () =>
      !!delivery.value &&
      !!network.value &&
      mayChangeDelivery(auth.user, delivery.value, network.value),
  )
  const next = computed(() => delivery.value && PRODUCER_NEXT[delivery.value.state])

  // The back freezes every open order with a past date, each night and at its start.
  const freezeWarning = computed(() =>
    delivery.value?.state === 'OPEN' &&
    delivery.value.freezeDate &&
    !countdown(delivery.value.freezeDate)
      ? 'La date de gel est passée. Changez-la et enregistrez, sinon la commande sera gelée cette nuit.'
      : '',
  )

  const CHANGED = {
    DELIVERY_STATE: 'La commande a changé entre-temps. Rechargez la page, puis réessayez.',
    NETWORK_INACTIVE: 'Ce réseau est inactif : la commande ne peut pas être ouverte.',
    DELIVERY_NOT_EMPTY: 'Cette commande a des achats : elle ne peut pas être supprimée.',
  }

  function show(found: DeliveryDto) {
    // A state chosen but not applied yet stays chosen: a save must not put the old one back.
    if (!delivery.value || wantedState.value === delivery.value.state)
      wantedState.value = found.state
    delivery.value = found
  }

  function fill(found: DeliveryDto) {
    form.name = found.name
    form.producerId = found.producer?.id ?? null
    form.freezeDate = found.freezeDate ?? ''
    form.distributionDate = found.distributionDate ?? ''
    form.description = found.description
    stored = JSON.stringify(form)
  }

  async function load() {
    loadFailure.value = ''
    missing.value = false
    try {
      const found = await deliveryApi.get(id)
      network.value = await networkApi.getOne(found.networkId)
      if (manages.value) {
        const list: Producer[] = (await memberApi.list(found.networkId))
          .filter((m) => m.roles.includes('PRODUCER'))
          .map((m) => ({ id: m.userId, firstName: m.firstName, lastName: m.lastName }))
        // The linked producer may have lost the role since: they stay in the list.
        if (found.producer && !list.some((p) => p.id === found.producer!.id))
          list.push(found.producer)
        producers.value = list
      }
      fill(found)
      show(found)
    } catch (e) {
      missing.value = isNotFound(e)
      loadFailure.value = apiErrorMessage(e, 'Impossible de charger la commande. Réessayez.', {
        404: "Cette commande n'existe pas, ou vous n'y avez pas accès.",
      })
    }
  }
  onMounted(load)

  /** Throws an Error with the message for the user. */
  async function store() {
    const sent = JSON.stringify(form)
    try {
      const saved = await deliveryApi.update(id, {
        name: form.name,
        ...(manages.value && { producerId: form.producerId }),
        freezeDate: form.freezeDate || null,
        distributionDate: form.distributionDate || null,
        description: form.description,
      })
      show(saved)
      stored = sent
    } catch (e) {
      throw new Error(
        apiErrorMessage(e, "La commande n'a pas pu être enregistrée. Réessayez.", {
          ...CHANGED,
          413: 'Description : 20 000 caractères au plus, mise en forme comprise.',
        }),
      )
    }
  }

  async function save() {
    if (isBusy) throw new Error(BUSY)
    done.value = ''
    failure.value = ''
    isBusy = true
    try {
      await store()
      done.value = 'Commande enregistrée.'
    } finally {
      isBusy = false
    }
  }

  /** P6: the text of the producer's profile is the usual description. Added after the one already typed, never in its place. */
  async function addProfileText() {
    if (isBusy) {
      failure.value = BUSY
      return
    }
    done.value = ''
    failure.value = ''
    isBusy = true
    try {
      const producerId = form.producerId!
      const { description } = await producerApi.get(producerId)
      // Another producer was chosen meanwhile: this text is not theirs.
      if (form.producerId !== producerId) return
      if (description) {
        form.description += description
        editorKey.value++
      }
      done.value = description
        ? 'Texte de la fiche ajouté à la description. Il reste à enregistrer.'
        : "La fiche de ce producteur n'a pas encore de texte."
    } catch (e) {
      failure.value = apiErrorMessage(e, 'Impossible de lire la fiche du producteur. Réessayez.', {
        404: "La fiche de ce producteur n'est pas accessible.",
      })
    } finally {
      isBusy = false
    }
  }

  async function changeState(state: DeliveryState) {
    if (isBusy) {
      failure.value = BUSY
      return
    }
    done.value = ''
    failure.value = ''
    // A half-typed date reads as empty: the browser tells it, else the date would be erased (#435).
    if (isEditable(delivery.value!.state) && !infos.value!.$el.reportValidity()) {
      failure.value =
        "L'état n'a pas changé. Un champ des informations est vide ou incomplet : corrigez-le, puis réessayez."
      return
    }
    isBusy = true
    try {
      // The new state may close the form: what was typed is saved first, or nothing changes.
      if (isEditable(delivery.value!.state) && JSON.stringify(form) !== stored) {
        try {
          await store()
        } catch (e) {
          failure.value = `L'état n'a pas changé. ${(e as Error).message}`
          return
        }
      }
      const changed = await deliveryApi.changeState(id, state)
      show(changed)
      // The form is closed in these states, and freezing may set the freeze date (G8).
      if (!isEditable(changed.state)) fill(changed)
      failure.value = ''
      done.value = `État de la commande : ${STATE_LABELS[changed.state]}.`
      // The button used may be gone: the focus goes to the new state.
      stateTitle.value?.focus()
    } catch (e) {
      failure.value = apiErrorMessage(e, "L'état n'a pas pu être changé. Réessayez.", CHANGED)
    } finally {
      isBusy = false
    }
  }

  async function remove() {
    confirmDialog.value?.close()
    if (isBusy) {
      failure.value = BUSY
      return
    }
    done.value = ''
    failure.value = ''
    isBusy = true
    try {
      await deliveryApi.remove(id)
    } catch (e) {
      failure.value = apiErrorMessage(
        e,
        "La commande n'a pas pu être supprimée. Réessayez.",
        CHANGED,
      )
      return
    } finally {
      isBusy = false
    }
    await router.push('/administration').catch(() => {
      failure.value = "La commande est supprimée. Retournez à l'administration."
    })
  }
</script>

<template>
  <div class="content">
    <CustomButton variant="white" to="/administration">Retour à l'administration</CustomButton>
    <h1>Gérer une commande</h1>

    <template v-if="loadFailure">
      <p role="alert" class="error">{{ loadFailure }}</p>
      <CustomButton v-if="!missing" variant="white" @click="load">Réessayer</CustomButton>
    </template>
    <p v-else-if="!delivery || !network" role="status">Chargement...</p>
    <p v-else-if="!mayChange">
      Vous ne pouvez pas modifier cette commande. Seuls son producteur et ceux qui gèrent le réseau
      le peuvent.
    </p>

    <template v-else>
      <p>
        <strong>{{ delivery.name }}</strong>, {{ network.name }}
      </p>
      <p v-if="failure" role="alert" class="error">{{ failure }}</p>
      <p role="status" class="done">{{ done }}</p>

      <section aria-labelledby="etat-titre" class="card">
        <h2 id="etat-titre" ref="stateTitle" tabindex="-1">
          État : {{ STATE_LABELS[delivery.state] }}
        </h2>
        <!-- Not role="status": the page keeps one such element, its own. -->
        <p aria-live="polite" class="done freeze-warning">{{ freezeWarning }}</p>
        <p v-if="isEditable(delivery.state)">
          Changer l'état enregistre aussi vos changements dans les informations.
        </p>
        <form v-if="manages" class="state" @submit.prevent="changeState(wantedState)">
          <label for="etat">Nouvel état</label>
          <select id="etat" v-model="wantedState">
            <option v-for="(label, state) in STATE_LABELS" :key="state" :value="state">
              {{ label }}
            </option>
          </select>
          <CustomButton type="submit" variant="green"> Changer l'état </CustomButton>
        </form>
        <template v-else-if="next">
          <p>Prochain état : {{ STATE_LABELS[next] }}. Vous ne pourrez pas revenir en arrière.</p>
          <CustomButton variant="green" @click="changeState(next)">
            Passer à l'état « {{ STATE_LABELS[next] }} »
          </CustomButton>
        </template>
        <p v-else-if="delivery.state === 'ADMINS'">
          Seuls ceux qui gèrent le réseau peuvent changer cet état.
        </p>
        <p v-else>La commande est finie : vous ne pouvez plus changer son état.</p>
      </section>

      <BaseForm
        v-if="isEditable(delivery.state)"
        ref="infos"
        title="Informations"
        submit-label="Enregistrer"
        :action="save"
      >
        <ElementForm v-model="form.name" title="Nom" obligatory autocomplete="off" />
        <div v-if="manages" class="field">
          <label for="producteur">Producteur</label>
          <select id="producteur" v-model="form.producerId">
            <option :value="null">Aucun</option>
            <option v-for="p in producers" :key="p.id" :value="p.id">
              {{ p.firstName }} {{ p.lastName }}
            </option>
          </select>
        </div>
        <ElementForm
          v-model="form.freezeDate"
          title="Date de gel (dernier jour pour commander)"
          type="date"
        />
        <ElementForm v-model="form.distributionDate" title="Date de distribution" type="date" />
        <CustomButton v-if="form.producerId" variant="white" @click="addProfileText">
          Ajouter le texte de la fiche du producteur
        </CustomButton>
        <RichTextEditor :key="editorKey" v-model="form.description" title="Description" />
      </BaseForm>

      <section v-else aria-labelledby="infos-titre" class="card">
        <h2 id="infos-titre">Informations</h2>
        <p>Une commande gelée ou terminée ne se modifie plus.</p>
        <ul>
          <li>
            Producteur :
            {{
              delivery.producer
                ? `${delivery.producer.firstName} ${delivery.producer.lastName}`
                : 'aucun'
            }}
          </li>
          <li v-if="delivery.freezeDate">Date de gel : {{ frenchDay(delivery.freezeDate) }}</li>
          <li v-if="delivery.distributionDate">
            Date de distribution : {{ frenchDay(delivery.distributionDate) }}
          </li>
        </ul>
        <RichText :html="delivery.description" />
      </section>

      <section aria-labelledby="produits-titre" class="card">
        <h2 id="produits-titre">Produits</h2>
        <CustomButton variant="white" :to="`/commandes/${id}/produits`">
          {{ isEditable(delivery.state) ? 'Gérer les produits' : 'Voir les produits' }}
        </CustomButton>
        <p v-if="delivery.state === 'PREPARATION'">
          <RouterLink :to="`/commandes/${id}/achats`">Prévisualiser la commande</RouterLink>
        </p>
        <p>
          <RouterLink :to="`/commandes/${id}/achats-membres`"
            >Voir les achats des membres</RouterLink
          >
        </p>
        <p v-if="manages && delivery.state === 'FROZEN'">
          <RouterLink :to="`/commandes/${id}/e-mail`">Écrire aux acheteurs</RouterLink>
        </p>
      </section>

      <CopyDelivery class="card" :delivery-id="id" :network="network" />

      <CustomButton
        ref="deleteButton"
        variant="red"
        class="delete"
        @click="confirmDialog?.showModal()"
      >
        Supprimer la commande
      </CustomButton>

      <dialog
        ref="confirmDialog"
        class="confirm"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-text"
        @close="deleteButton?.$el.focus()"
      >
        <h2 id="confirm-title">Supprimer la commande « {{ delivery.name }} » ?</h2>
        <p id="confirm-text">Cette action est définitive.</p>
        <div class="actions">
          <CustomButton variant="white" @click="confirmDialog?.close()">Annuler</CustomButton>
          <CustomButton variant="red" @click="remove">Supprimer définitivement</CustomButton>
        </div>
      </dialog>
    </template>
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

  .card {
    margin-bottom: var(--space-6);
    padding: var(--space-4) var(--space-6);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }

  h2 {
    margin-block: var(--space-2);
  }

  .state {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }

  label {
    padding-left: 0.3rem;
    font-weight: bold;
  }

  select {
    max-width: 100%;
    padding: 0.5rem;
    font-size: 1rem;
    border-radius: 8px;
  }

  .delete {
    margin-top: var(--space-6);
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

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
