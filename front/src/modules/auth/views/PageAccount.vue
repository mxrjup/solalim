<script setup lang="ts">
  import { nextTick, onMounted, reactive, ref } from 'vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'
  import { apiErrorMessage } from '@/config/axios'
  import MyRank from '@/modules/delivery/components/MyRank.vue'
  import { accountApi, type AccountDto } from '../services/account.api'
  import { useAuthStore } from '../store'

  // Inventory C10 (my rank), C11 (my details), C12 (link to the password page), C13 (close my account).
  const auth = useAuthStore()
  // The API refuses the closing of an admin account (403 ADMIN_ACCOUNT).
  const isAdmin = auth.user?.globalRole !== 'NONE'
  const isProducer = auth.user?.memberships.some((m) => m.roles.includes('PRODUCER'))

  const email = ref('')
  const form = reactive({ firstName: '', lastName: '', phone: '' })
  const isLoaded = ref(false)
  const loadError = ref('')
  const status = ref('')
  const leaveError = ref('')
  const isLeaving = ref(false)
  const isClosed = ref(false)
  const statusLine = ref<HTMLElement>()
  const leaveDialog = ref<HTMLDialogElement>()
  let openedFrom: HTMLElement | null = null

  function show(account: AccountDto) {
    email.value = account.email
    form.firstName = account.firstName
    form.lastName = account.lastName
    form.phone = account.phone ?? ''
  }

  async function load() {
    loadError.value = ''
    try {
      show(await accountApi.get())
      isLoaded.value = true
    } catch (e) {
      loadError.value = apiErrorMessage(e, 'Impossible de charger votre compte. Réessayez.')
    }
  }
  onMounted(load)

  /** The focus goes to the message, at the top of the page. */
  async function tell(text: string) {
    status.value = text
    await nextTick()
    statusLine.value?.focus()
  }

  async function save() {
    status.value = ''
    try {
      const account = await accountApi.update({ ...form })
      show(account)
      if (auth.user) {
        auth.user.firstName = account.firstName
        auth.user.lastName = account.lastName
      }
    } catch (e) {
      throw new Error(apiErrorMessage(e, "Vos informations n'ont pas été enregistrées. Réessayez."))
    }
    await tell('Vos informations sont enregistrées.')
  }

  // The clicked button, not document.activeElement: Safari does not focus a clicked button.
  function askLeave(event: MouseEvent) {
    if (isLeaving.value) return
    openedFrom = event.currentTarget as HTMLElement
    leaveDialog.value?.showModal()
  }

  async function leave() {
    if (isLeaving.value) return
    isLeaving.value = true
    leaveError.value = ''
    status.value = 'Fermeture en cours...'
    leaveDialog.value?.close()
    try {
      await accountApi.leave()
      isClosed.value = true
      auth.user = null
      await tell('Votre compte est fermé. Vous êtes déconnecté.')
    } catch (e) {
      status.value = ''
      leaveError.value = apiErrorMessage(e, "Votre compte n'a pas été fermé. Réessayez.", {
        ADMIN_ACCOUNT: "Un compte d'administrateur ne peut pas être fermé ici.",
      })
    } finally {
      isLeaving.value = false
    }
  }
</script>

<template>
  <div class="content">
    <h1 class="title">Mon compte</h1>

    <!-- Always in the page, so that screen readers announce the change of its text. -->
    <p ref="statusLine" class="status" role="status" tabindex="-1">{{ status }}</p>

    <p v-if="isClosed"><RouterLink to="/">Aller à l'accueil</RouterLink></p>

    <template v-else>
      <template v-if="loadError">
        <p role="alert" class="error">{{ loadError }}</p>
        <CustomButton variant="white" @click="load">Réessayer</CustomButton>
      </template>
      <p v-else-if="!isLoaded" role="status">Chargement...</p>
      <template v-else>
        <p class="email">
          Adresse e-mail : <strong>{{ email }}</strong><br />
          Pour changer cette adresse, demandez à un administrateur.
        </p>
        <BaseForm title="Mes informations" submitLabel="Enregistrer" :action="save">
          <ElementForm
            title="Prénom"
            autocomplete="given-name"
            v-model="form.firstName"
            obligatory
          />
          <ElementForm title="Nom" autocomplete="family-name" v-model="form.lastName" obligatory />
          <ElementForm
            title="Téléphone (par exemple 06 12 34 56 78)"
            autocomplete="tel"
            v-model="form.phone"
          />
        </BaseForm>
      </template>

      <template v-if="isProducer">
        <h2>Fiche de producteur</h2>
        <p>
          <RouterLink :to="`/producteurs/${auth.user?.id}`">Voir ma fiche de producteur</RouterLink>
        </p>
      </template>

      <MyRank />

      <h2>Mot de passe</h2>
      <p><RouterLink to="/mot-de-passe">Changer mon mot de passe</RouterLink></p>

      <h2>Fermer mon compte</h2>
      <p v-if="isAdmin">
        Un compte d'administrateur ne peut pas être fermé ici. Demandez à un administrateur
        national.
      </p>
      <template v-else>
        <p>Vous quittez tous vos réseaux et vous ne pouvez plus vous connecter.</p>
        <CustomButton variant="red" @click="askLeave">Fermer mon compte</CustomButton>
        <p v-if="leaveError" role="alert" class="error">{{ leaveError }}</p>
      </template>
    </template>

    <dialog
      ref="leaveDialog"
      class="confirm"
      aria-labelledby="fermer-titre"
      aria-describedby="fermer-texte"
      @close="openedFrom?.focus()"
    >
      <h2 id="fermer-titre">Fermer votre compte ?</h2>
      <p id="fermer-texte">
        Vous perdez tous vos rôles dans vos réseaux. Vous ne pouvez pas rouvrir le compte vous-même.
        Vos données ne sont pas effacées tout de suite. Pour rouvrir le compte ou faire effacer vos
        données, demandez à un administrateur national.
      </p>
      <div class="actions">
        <CustomButton variant="white" @click="leaveDialog?.close()">Annuler</CustomButton>
        <CustomButton variant="red" @click="leave">Confirmer la fermeture</CustomButton>
      </div>
    </dialog>
  </div>
</template>

<style scoped>
  .content {
    max-width: 32rem;
    width: 100%;
    margin: 0 auto;
  }

  a {
    color: var(--color-primary);
  }

  .status {
    font-weight: 600;
  }

  .status:empty {
    margin: 0;
  }

  .email {
    overflow-wrap: anywhere;
  }

  .error {
    color: var(--color-error);
    font-weight: 600;
  }

  .content :deep(.custom-button) {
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

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
  }
</style>
