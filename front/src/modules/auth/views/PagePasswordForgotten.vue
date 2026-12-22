<script setup lang="ts">
  import { nextTick, ref } from 'vue'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'
  import { apiErrorMessage } from '@/config/axios'
  import { authApi } from '../services/auth.api'

  // Inventory V6. The API gives the same answer for any address: this page never says if an account exists.
  const email = ref('')
  const isDone = ref(false)
  const confirmation = ref<HTMLElement | null>(null)

  async function send() {
    try {
      await authApi.forgotPassword(email.value)
    } catch (e) {
      throw new Error(apiErrorMessage(e, "Impossible d'envoyer la demande. Réessayez."))
    }
    isDone.value = true
    // The form is gone: the focus goes to the confirmation (RGAA 7.5, 10.7).
    await nextTick()
    confirmation.value?.focus()
  }
</script>

<template>
  <div class="content">
    <h1 class="title">Mot de passe oublié</h1>

    <!-- Always in the page, so that screen readers announce the change of its text. -->
    <p role="status" ref="confirmation" tabindex="-1">
      {{
        isDone ? 'Demande reçue. Si un compte actif a cette adresse, un e-mail lui est envoyé.' : ''
      }}
    </p>

    <template v-if="isDone">
      <p>Ouvrez le lien de l'e-mail dans l'heure. Il marche une seule fois.</p>
      <p>
        Pas d'e-mail ? Regardez dans les messages indésirables. Attendez 5 minutes avant une
        nouvelle demande. Sinon, demandez un nouveau mot de passe à un administrateur.
      </p>
    </template>
    <template v-else>
      <p>Écrivez l'adresse de votre compte. Vous recevez un lien pour choisir un mot de passe.</p>
      <BaseForm title="Recevoir un lien" submitLabel="Recevoir un lien" :action="send">
        <ElementForm
          title="Adresse e-mail"
          type="email"
          autocomplete="email"
          v-model="email"
          obligatory
        />
      </BaseForm>
    </template>
    <p><RouterLink to="/connexion">Retour à la connexion</RouterLink></p>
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
</style>
