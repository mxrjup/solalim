<script setup lang="ts">
  import { computed, nextTick, ref } from 'vue'
  import { useRouter } from 'vue-router'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage } from '@/config/axios'
  import { parityEnabled } from '@/config/features'
  import { useAuthStore } from '@/modules/auth/store'
  import TemporaryPassword from './TemporaryPassword.vue'
  import { userApi } from '../services/user.api'
  import type { UserDto } from '../types'

  // Never shown for one's own account: the back answers 409 SELF_ACTION (ADR 0005).
  const props = defineProps<{ user: UserDto }>()
  const emit = defineEmits<{ changed: [user: UserDto] }>()

  const router = useRouter()
  const auth = useAuthStore()
  const national = computed(() => auth.user?.globalRole === 'NATIONAL_ADMIN')
  const name = computed(() => `${props.user.firstName} ${props.user.lastName}`)

  // A6: never another national admin, nor an account that is stopped or waits for a new password.
  const mayImpersonate = computed(
    () =>
      parityEnabled &&
      national.value &&
      props.user.active &&
      props.user.globalRole !== 'NATIONAL_ADMIN' &&
      !props.user.mustChangePassword,
  )

  const ERRORS = {
    LAST_NATIONAL_ADMIN: 'C’est le dernier admin national actif : ce compte doit rester.',
    403: 'Seul un admin national peut faire cette action sur ce compte.',
  }
  const status = ref('')
  const error = ref('')
  const password = ref('')
  const expiresAt = ref<string | null>(null)
  // One request at a time: a second reset would cancel the password just shown.
  const busy = ref(false)
  const passwordTitle = ref<HTMLElement>()
  // Native modal dialog, like the network deletion (T24): focus stays inside, Escape closes it.
  const confirmDialog = ref<HTMLDialogElement>()
  const understood = ref(false)

  async function run(action: () => Promise<void>, fallback: string) {
    status.value = ''
    error.value = ''
    busy.value = true
    try {
      await action()
    } catch (e) {
      error.value = apiErrorMessage(e, fallback, ERRORS)
    } finally {
      busy.value = false
    }
  }

  const toggleActive = () =>
    run(async () => {
      const active = !props.user.active
      emit('changed', await userApi.setActive(props.user.id, active))
      status.value = active ? `Compte de ${name.value} réactivé.` : `Compte de ${name.value} désactivé.`
    }, 'L’action a échoué. Réessayez.')

  const resetPassword = () =>
    run(async () => {
      const reset = await userApi.resetPassword(props.user.id)
      password.value = reset.temporaryPassword
      expiresAt.value = reset.temporaryPasswordExpiresAt
      emit('changed', { ...props.user, temporaryPasswordExpiresAt: expiresAt.value })
      // The new block gets the focus, so a screen reader reads the password (RGAA 12.8).
      await nextTick()
      passwordTitle.value?.focus()
    }, 'Le mot de passe n’a pas été remis. Réessayez.')

  async function impersonate() {
    status.value = ''
    error.value = ''
    busy.value = true
    try {
      await auth.impersonate(props.user.id)
      window.location.assign('/')
    } catch (e) {
      error.value = (e as Error).message
    } finally {
      busy.value = false
    }
  }

  function askDelete() {
    understood.value = false
    confirmDialog.value?.showModal()
  }

  const remove = () =>
    run(async () => {
      confirmDialog.value?.close()
      await userApi.remove(props.user.id)
      await router.push('/comptes')
    }, 'La suppression a échoué. Réessayez.')
</script>

<template>
  <section class="actions" aria-labelledby="actions-title">
    <h2 id="actions-title">Actions sur le compte</h2>
    <p>
      État : <strong>{{ user.active ? 'actif' : 'désactivé' }}</strong>.
      {{
        user.active
          ? 'Désactiver bloque la connexion et ferme les sessions. Vous pouvez réactiver le compte.'
          : 'Réactiver permet à la personne de se connecter de nouveau.'
      }}
    </p>
    <CustomButton
      :variant="user.active ? 'white' : 'green'"
      :disabled="busy"
      @click="toggleActive"
    >
      {{ user.active ? 'Désactiver le compte' : 'Réactiver le compte' }}
    </CustomButton>

    <p>
      Remettre un mot de passe temporaire ferme les sessions de la personne. Elle choisit un
      nouveau mot de passe à sa prochaine connexion.
    </p>
    <CustomButton variant="white" :disabled="busy" @click="resetPassword">
      Remettre un mot de passe temporaire
    </CustomButton>
    <div v-if="password" class="password-block">
      <h3 ref="passwordTitle" tabindex="-1">Nouveau mot de passe de {{ name }}</h3>
      <TemporaryPassword :password="password" :expiresAt="expiresAt" />
    </div>

    <template v-if="mayImpersonate">
      <p>
        Pour aider la personne, voyez Solalim comme elle pendant une heure au plus. Vous pouvez lire,
        mais pas modifier. Le journal garde cette action.
      </p>
      <CustomButton variant="white" :disabled="busy" @click="impersonate">
        Voir Solalim comme cette personne
      </CustomButton>
    </template>

    <template v-if="national">
      <p>Supprimer efface le compte et ses données personnelles. On ne peut pas annuler.</p>
      <CustomButton variant="red" @click="askDelete">Supprimer définitivement</CustomButton>
    </template>

    <p role="status">{{ status }}</p>
    <p v-if="error" role="alert" class="error">{{ error }}</p>

    <dialog
      v-if="national"
      ref="confirmDialog"
      class="confirm"
      aria-labelledby="delete-title"
      aria-describedby="delete-text"
    >
      <h2 id="delete-title">Supprimer le compte de {{ name }} ?</h2>
      <p id="delete-text">
        Le compte, ses adhésions et ses données personnelles sont effacés. La personne ne peut
        plus se connecter. Le journal garde seulement le numéro du compte. Cette action est
        définitive : pour arrêter le compte sans le perdre, désactivez-le plutôt.
      </p>
      <label class="check">
        <input v-model="understood" type="checkbox" />
        J’ai compris : la suppression est définitive.
      </label>
      <div class="buttons">
        <CustomButton variant="white" @click="confirmDialog?.close()">Annuler</CustomButton>
        <CustomButton variant="red" :disabled="!understood || busy" @click="remove">
          Supprimer définitivement
        </CustomButton>
      </div>
    </dialog>
  </section>
</template>

<style scoped>
  .actions {
    max-width: 40rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin-top: 1rem;
  }

  .password-block {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }

  .confirm {
    max-width: min(32rem, calc(100vw - 2rem));
    border: 2px solid #333;
    border-radius: 8px;
    padding: 1.5rem;
  }

  .confirm::backdrop {
    background: rgb(0 0 0 / 50%);
  }

  .check input {
    width: 1.1rem;
    height: 1.1rem;
    vertical-align: middle;
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 1rem;
  }

  .confirm :deep(.custom-button) {
    padding: 0.6rem 1.5rem;
  }
</style>
