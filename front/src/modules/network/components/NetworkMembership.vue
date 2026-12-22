<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage } from '@/config/axios'
  import { useAuthStore } from '@/modules/auth/store'
  import { authApi } from '@/modules/auth/services/auth.api'
  import { candidacyApi } from '../services/candidacy.api'

  // Inventory V3 (my status in the network), C2 (apply), C3 (cancel), C4 (leave).
  const props = defineProps<{ networkId: number }>()
  const auth = useAuthStore()

  const done = ref('')
  const failure = ref('')
  const isSending = ref(false)
  const title = ref<HTMLElement>()
  const leaveDialog = ref<HTMLDialogElement>()
  let openedFrom: HTMLElement | null = null

  const roles = computed(
    () => auth.user?.memberships.find((m) => m.networkId === props.networkId)?.roles ?? [],
  )
  const isCandidate = computed(() => roles.value.includes('CANDIDATE'))
  // POST /leave ends these roles; a referent or producer role stays.
  const canLeave = computed(() => roles.value.some((r) => r === 'BUYER' || r === 'REGULATOR'))
  const statusText = computed(() => {
    if (roles.value.includes('BUYER')) return 'Vous êtes membre de ce réseau.'
    if (isCandidate.value)
      return 'Votre candidature est en attente. Un responsable du réseau doit y répondre.'
    if (roles.value.length)
      return "Vous avez un rôle dans ce réseau, mais vous n'êtes pas acheteur."
    return "Vous n'êtes pas membre de ce réseau."
  })

  // The store keeps the roles read at the first page: a manager may have answered since.
  async function refresh() {
    if (auth.user) auth.user = await authApi.me()
  }
  onMounted(() => refresh().catch(() => undefined))

  // Buttons stay enabled: a disabled button would lose the keyboard focus. A second click meanwhile is ignored.
  async function send(action: () => Promise<string>, missing: string) {
    if (isSending.value) return
    isSending.value = true
    done.value = ''
    failure.value = ''
    try {
      done.value = await action()
    } catch (e) {
      failure.value = apiErrorMessage(e, "L'action a échoué. Réessayez.", {
        404: missing,
        ALREADY_MEMBER: 'Vous êtes déjà membre de ce réseau.',
        CONCURRENT_CHANGE: 'Votre statut a changé entre-temps. Réessayez.',
      })
    }
    // Also after an error: the roles may have changed since the page was opened.
    try {
      await refresh()
    } catch {
      failure.value ||= 'Votre statut affiché peut être ancien. Rechargez la page.'
    }
    isSending.value = false
    // The clicked button may be gone: the focus must not fall back to the top of the page.
    title.value?.focus()
  }

  const apply = () =>
    send(
      async () =>
        (await candidacyApi.apply(props.networkId)) === 'MEMBER'
          ? 'Vous avez rejoint le réseau.'
          : 'Candidature envoyée.',
      "Ce réseau n'est plus ouvert aux candidatures.",
    )

  const cancel = () =>
    send(async () => {
      await candidacyApi.cancel(props.networkId)
      return 'Candidature annulée.'
    }, "Votre candidature n'est plus en attente.")

  // The clicked button, not document.activeElement: Safari does not focus a clicked button.
  function askLeave(event: MouseEvent) {
    openedFrom = event.currentTarget as HTMLElement
    leaveDialog.value?.showModal()
  }

  function leave() {
    leaveDialog.value?.close()
    return send(async () => {
      await candidacyApi.leave(props.networkId)
      return 'Vous avez quitté le réseau.'
    }, "Vous n'êtes plus membre de ce réseau.")
  }
</script>

<template>
  <section class="membership" aria-labelledby="adhesion-titre">
    <h2 id="adhesion-titre" ref="title" tabindex="-1">Votre adhésion</h2>
    <template v-if="!auth.user">
      <p>Connectez-vous pour rejoindre ce réseau.</p>
      <CustomButton variant="green" :to="`/connexion?redirect=/network/${networkId}`">
        Se connecter
      </CustomButton>
    </template>
    <template v-else>
      <p>{{ statusText }}</p>
      <div class="actions">
        <CustomButton v-if="isCandidate" variant="white" @click="cancel">
          Annuler ma candidature
        </CustomButton>
        <CustomButton v-else-if="!roles.includes('BUYER')" variant="green" @click="apply">
          Rejoindre le réseau
        </CustomButton>
        <CustomButton v-if="canLeave" variant="red" @click="askLeave">
          Quitter le réseau
        </CustomButton>
      </div>
    </template>
    <p class="status" role="status">{{ done }}</p>
    <p v-if="failure" class="error" role="alert">{{ failure }}</p>

    <dialog
      ref="leaveDialog"
      class="confirm"
      aria-labelledby="quitter-titre"
      aria-describedby="quitter-texte"
      @close="openedFrom?.focus()"
    >
      <h2 id="quitter-titre">Quitter ce réseau ?</h2>
      <p id="quitter-texte">
        Vous ne serez plus acheteur ni régulateur, et vous perdrez votre sous-groupe. Un rôle de
        référent ou de producteur reste. Pour revenir, il faudra rejoindre le réseau de nouveau.
      </p>
      <div class="actions">
        <CustomButton variant="white" @click="leaveDialog?.close()">Rester</CustomButton>
        <CustomButton variant="red" @click="leave">Confirmer le départ</CustomButton>
      </div>
    </dialog>
  </section>
</template>

<style scoped>
  .membership {
    width: 100%;
    margin: 1rem 0;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
  }

  .membership :deep(.custom-button) {
    padding-inline: 1.5rem;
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

  .status {
    font-weight: 600;
  }

  .status:empty {
    margin: 0;
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
