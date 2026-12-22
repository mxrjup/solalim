<script setup lang="ts">
  import { computed, nextTick, ref, watch } from 'vue'
  import { useRoute } from 'vue-router'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'
  import { apiErrorMessage } from '@/config/axios'
  import { can } from '@/modules/auth/permissions'
  import { useAuthStore } from '@/modules/auth/store'
  import { networkApi } from '@/modules/network/services/network.api'
  import type { NetworkResponseDto } from '@/modules/network/types/NetworkResponseDto'
  import { messageApi } from '../services/message.api'
  import type { MessageDto } from '../types'

  // Inventory G15, P7 (network) and A5 (everybody). Two routes: `/messages` (all my networks) and
  // `/network/:id/messages` (one network, where its managers and producers write).
  const route = useRoute()
  const auth = useAuthStore()
  const networkId = computed(() => (route.params.id ? Number(route.params.id) : null))

  const network = ref<NetworkResponseDto | null>(null)
  // null until the list is read: an empty list after a failed load would be a false answer.
  const messages = ref<MessageDto[] | null>(null)
  const failure = ref('')
  const actionFailure = ref('')
  const status = ref('')
  const title = ref('')
  const text = ref('')
  const edited = ref<MessageDto | null>(null)
  const toDelete = ref<MessageDto | null>(null)
  const formBox = ref<HTMLElement>()
  const listTitle = ref<HTMLElement>()
  const confirmDialog = ref<HTMLDialogElement>()
  let openedFrom: HTMLElement | null = null

  const produces = (id: number) =>
    !!auth.user?.memberships.some((m) => m.networkId === id && m.roles.includes('PRODUCER'))
  /** Outside the page of a network its region is unknown: only its referent manages it there. */
  const manages = (id: number) =>
    can(auth.user, 'editNetwork', id, id === network.value?.id ? regionCode.value : null)
  const regionCode = computed(() => network.value?.commune?.region.code ?? null)
  const isNational = computed(() => auth.user?.globalRole === 'NATIONAL_ADMIN')

  const canWrite = computed(() =>
    networkId.value === null
      ? isNational.value
      : manages(networkId.value) || produces(networkId.value),
  )
  const writableNetworks = computed(() =>
    (auth.user?.memberships ?? []).filter((m) => manages(m.networkId) || produces(m.networkId)),
  )
  /** The same rule as the back: a manager, or the author who may still write there. */
  const canChange = (m: MessageDto) =>
    m.networkId === null
      ? isNational.value
      : manages(m.networkId) || (m.authorId === auth.user?.id && produces(m.networkId))

  const recipient = (m: MessageDto) =>
    m.networkId === null
      ? 'À tout le monde'
      : m.networkId === network.value?.id
        ? network.value.name
        : (auth.user?.memberships.find((x) => x.networkId === m.networkId)?.networkName ??
          `Réseau n° ${m.networkId}`)

  const day = (iso: string) =>
    new Date(iso).toLocaleDateString('fr-FR', { dateStyle: 'long', timeZone: 'Europe/Paris' })

  async function load() {
    const id = networkId.value
    failure.value = ''
    try {
      const [found, list] = await Promise.all([
        id === null ? null : networkApi.getOne(id),
        messageApi.list(id ?? undefined),
      ])
      // Another page was opened meanwhile: it answers for itself.
      if (id !== networkId.value) return
      network.value = found
      messages.value = list
    } catch (e) {
      if (id === networkId.value)
        failure.value = apiErrorMessage(e, 'Impossible de charger les messages. Réessayez.', {
          403: 'Seuls les membres de ce réseau lisent ses messages.',
          404: "Ce réseau n'existe pas, ou il est masqué ou inactif.",
        })
    }
  }

  // The two routes share this component: Vue keeps the same instance from one to the other.
  watch(
    networkId,
    () => {
      network.value = null
      messages.value = null
      actionFailure.value = ''
      status.value = ''
      clearForm()
      return load()
    },
    { immediate: true },
  )

  function clearForm() {
    edited.value = null
    title.value = ''
    text.value = ''
  }

  async function edit(message: MessageDto) {
    edited.value = message
    title.value = message.title
    text.value = message.text
    status.value = ''
    actionFailure.value = ''
    await nextTick()
    formBox.value?.querySelector('input')?.focus()
  }

  async function cancelEdit() {
    const id = edited.value?.id
    clearForm()
    await nextTick()
    document.getElementById(`modifier-${id}`)?.focus()
  }

  async function save() {
    status.value = ''
    actionFailure.value = ''
    // `required` accepts spaces only: the back refuses them.
    const missing = [
      !title.value.trim() && 'Titre : champ obligatoire.',
      !text.value.trim() && 'Texte : champ obligatoire.',
    ].filter(Boolean)
    if (missing.length) throw new Error(missing.join(' '))
    const content = { title: title.value.trim(), text: text.value.trim() }
    const target = edited.value
    const list = messages.value ?? []
    try {
      if (target) {
        const saved = await messageApi.update(target.id, content)
        messages.value = list.map((m) => (m.id === saved.id ? saved : m))
      } else messages.value = [await messageApi.create(networkId.value, content), ...list]
    } catch (e) {
      throw new Error(
        apiErrorMessage(e, "Le message n'a pas pu être enregistré. Réessayez.", {
          404: target
            ? "Ce message n'existe plus. Rechargez la page."
            : "Ce réseau n'existe plus, ou il est masqué ou inactif.",
        }),
      )
    }
    status.value = target ? 'Message modifié.' : 'Message publié.'
    clearForm()
    // The submit button was disabled during the call: the focus must not be lost.
    listTitle.value?.focus()
  }

  // The clicked button, not document.activeElement: Safari does not focus a clicked button.
  function askDelete(message: MessageDto, event: MouseEvent) {
    openedFrom = event.currentTarget as HTMLElement
    toDelete.value = message
    confirmDialog.value?.showModal()
  }

  async function remove() {
    const message = toDelete.value
    confirmDialog.value?.close()
    if (!message) return
    status.value = ''
    actionFailure.value = ''
    try {
      await messageApi.remove(message.id)
    } catch (e) {
      actionFailure.value = apiErrorMessage(e, "Le message n'a pas pu être supprimé. Réessayez.", {
        404: "Ce message n'existe plus. Rechargez la page.",
      })
      return
    }
    messages.value = (messages.value ?? []).filter((m) => m.id !== message.id)
    if (edited.value?.id === message.id) clearForm()
    status.value = `Message « ${message.title} » supprimé.`
    listTitle.value?.focus()
  }
</script>

<template>
  <div class="content">
    <CustomButton v-if="networkId !== null" variant="white" :to="`/network/${networkId}`">
      Retour au réseau
    </CustomButton>
    <h1>{{ networkId === null ? 'Messages' : 'Messages du réseau' }}</h1>
    <p v-if="network" class="network">{{ network.name }}</p>

    <template v-if="failure">
      <p role="alert" class="error">{{ failure }}</p>
      <CustomButton variant="white" @click="load">Réessayer</CustomButton>
    </template>
    <p v-else-if="!messages">Chargement...</p>

    <template v-else>
      <div v-if="canWrite || edited" ref="formBox">
        <BaseForm
          :title="
            edited
              ? `Modifier « ${edited.title} »`
              : networkId === null
                ? 'Écrire à tout le monde'
                : 'Écrire un message'
          "
          :action="save"
          :submit-label="edited ? 'Enregistrer' : 'Publier'"
        >
          <ElementForm
            v-model="title"
            title="Titre (100 caractères au plus)"
            :maxlength="100"
            obligatory
          />
          <ElementForm
            v-model="text"
            title="Texte (280 caractères au plus)"
            type="textarea"
            :maxlength="280"
            obligatory
          />
          <CustomButton v-if="edited" variant="white" @click="cancelEdit">Annuler</CustomButton>
        </BaseForm>
      </div>
      <template v-if="networkId === null && writableNetworks.length">
        <h2>Écrire à un réseau</h2>
        <ul>
          <li v-for="m in writableNetworks" :key="m.networkId">
            <RouterLink :to="`/network/${m.networkId}/messages`">{{ m.networkName }}</RouterLink>
          </li>
        </ul>
      </template>

      <h2 ref="listTitle" tabindex="-1">Messages publiés</h2>
      <p class="status" role="status">{{ status }}</p>
      <p v-if="actionFailure" class="error" role="alert">{{ actionFailure }}</p>
      <p v-if="!messages.length">Aucun message.</p>
      <ul v-else class="messages">
        <li v-for="m in messages" :key="m.id">
          <h3>{{ m.title }}</h3>
          <p class="facts">{{ recipient(m) }} · {{ day(m.createdAt) }}</p>
          <p class="text">{{ m.text }}</p>
          <div v-if="canChange(m)" class="actions">
            <CustomButton
              :id="`modifier-${m.id}`"
              variant="white"
              :aria-label="`Modifier ${m.title}`"
              @click="edit(m)"
            >
              Modifier
            </CustomButton>
            <CustomButton
              variant="red"
              :aria-label="`Supprimer ${m.title}`"
              @click="askDelete(m, $event)"
            >
              Supprimer
            </CustomButton>
          </div>
        </li>
      </ul>
    </template>

    <dialog
      ref="confirmDialog"
      class="confirm"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-text"
      @close="openedFrom?.isConnected && openedFrom.focus()"
    >
      <h2 id="confirm-title">Supprimer le message « {{ toDelete?.title }} » ?</h2>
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

  .network {
    font-weight: 600;
    font-size: 1.2rem;
  }

  .messages {
    padding: 0;
    list-style: none;
  }

  .messages li {
    margin-bottom: var(--space-4);
    padding: var(--space-4) var(--space-6);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    overflow-wrap: anywhere;
  }

  h3 {
    margin: 0;
  }

  .facts {
    margin: 0;
    font-size: 0.9rem;
  }

  /* Plain text: the line breaks of the author are kept. */
  .text {
    white-space: pre-line;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-4);
  }

  a {
    color: var(--color-primary);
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

  .error {
    color: #c00000;
    font-weight: 600;
  }

  .status:empty {
    margin: 0;
  }
</style>
