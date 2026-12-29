<script setup lang="ts">
  import { computed, nextTick, onMounted, ref } from 'vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'
  import { apiErrorMessage, isNotFound } from '@/config/axios'
  import { can } from '@/modules/auth/permissions'
  import { useAuthStore } from '@/modules/auth/store'
  import { networkApi } from '@/modules/network/services/network.api'
  import type { NetworkResponseDto } from '@/modules/network/types/NetworkResponseDto'
  import { MESSAGE_LIMIT, messageApi } from '../services/message.api'
  import type { MessageDto } from '../types'

  // Inventory G15, P7 (messages of a network) and A5 (messages to everybody).
  /** null: the messages of all my networks. */
  const props = defineProps<{ networkId: number | null }>()
  const auth = useAuthStore()

  const network = ref<NetworkResponseDto | null>(null)
  // null until the list is read: an empty list after a failed load would be a false answer.
  const messages = ref<MessageDto[] | null>(null)
  /** The API gave as many messages as it can: there may be older ones. */
  const isCut = ref(false)
  const failure = ref('')
  const actionFailure = ref('')
  const status = ref('')
  const title = ref('')
  const text = ref('')
  const edited = ref<MessageDto | null>(null)
  /** The new message being written, put aside while another one is edited (#441). */
  let draft = { title: '', text: '' }
  const toDelete = ref<MessageDto | null>(null)
  const formBox = ref<HTMLElement>()
  const listTitle = ref<HTMLElement>()
  const confirmDialog = ref<HTMLDialogElement>()
  let openedFrom: HTMLElement | null = null
  // The form of a call in progress stays: its error must have a place to show.
  const isSaving = ref(false)

  const produces = (id: number) =>
    !!auth.user?.memberships.some((m) => m.networkId === id && m.roles.includes('PRODUCER'))
  /** Outside the page of a network its region is unknown: only its referent manages it there. */
  const manages = (id: number) =>
    can(auth.user, 'editNetwork', id, id === network.value?.id ? regionCode.value : null)
  const regionCode = computed(() => network.value?.commune?.region.code ?? null)
  const isNational = computed(() => auth.user?.globalRole === 'NATIONAL_ADMIN')

  const canWrite = computed(() =>
    props.networkId === null
      ? isNational.value
      : manages(props.networkId) || produces(props.networkId),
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
    failure.value = ''
    try {
      ;[network.value, messages.value] = await Promise.all([
        props.networkId === null ? null : networkApi.getOne(props.networkId),
        messageApi.list(props.networkId ?? undefined),
      ])
      isCut.value = messages.value.length >= MESSAGE_LIMIT
    } catch (e) {
      failure.value = apiErrorMessage(e, 'Impossible de charger les messages. Réessayez.', {
        403: 'Seuls les membres de ce réseau lisent ses messages.',
        404: "Ce réseau n'existe pas, ou il est masqué ou inactif.",
      })
    }
  }
  onMounted(load)

  /** Back to the new message: its draft, or empty fields. */
  function clearForm() {
    edited.value = null
    title.value = draft.title
    text.value = draft.text
    draft = { title: '', text: '' }
  }

  const forget = (id: number) => {
    messages.value = (messages.value ?? []).filter((m) => m.id !== id)
  }

  async function edit(message: MessageDto) {
    if (isSaving.value) return
    if (!edited.value) draft = { title: title.value, text: text.value }
    edited.value = message
    title.value = message.title
    text.value = message.text
    status.value = ''
    actionFailure.value = ''
    await nextTick()
    formBox.value?.querySelector('input')?.focus()
  }

  async function cancelEdit() {
    if (isSaving.value) return
    const id = edited.value?.id
    clearForm()
    await nextTick()
    // The message may be gone (404 on save).
    ;(document.getElementById(`modifier-${id}`) ?? listTitle.value)?.focus()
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
    isSaving.value = true
    try {
      if (target) {
        const saved = await messageApi.update(target.id, content)
        messages.value = (messages.value ?? []).map((m) => (m.id === saved.id ? saved : m))
      } else {
        const created = await messageApi.create(props.networkId, content)
        messages.value = [created, ...(messages.value ?? [])]
      }
    } catch (e) {
      if (target && isNotFound(e)) forget(target.id)
      throw new Error(
        apiErrorMessage(e, "Le message n'a pas pu être enregistré. Réessayez.", {
          404: target
            ? "Ce message n'existe plus, ou son réseau est masqué ou inactif. Copiez votre texte, puis cliquez sur « Annuler »."
            : "Ce réseau n'existe plus, ou il est masqué ou inactif.",
        }),
      )
    } finally {
      isSaving.value = false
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
        404: "Ce message n'existe plus, ou son réseau est masqué ou inactif.",
      })
      if (isNotFound(e)) {
        forget(message.id)
        listTitle.value?.focus()
      }
      return
    }
    forget(message.id)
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
          :key="edited?.id ?? 'new'"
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
          <CustomButton v-if="edited" variant="white" :aria-disabled="isSaving" @click="cancelEdit">
            Annuler
          </CustomButton>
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
      <p v-if="isCut">La liste montre seulement les messages les plus récents.</p>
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
              :aria-disabled="isSaving"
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
