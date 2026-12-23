<script setup lang="ts">
  import { nextTick, reactive, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'
  import { apiErrorCode, apiErrorMessage } from '@/config/axios'
  import { authApi } from '../services/auth.api'
  import { useAuthStore } from '../store'

  // Inventory V6: the page of the link in the e-mail, /password/reset#token=… (ADR 0009).
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()

  const form = reactive({ newPassword: '', confirmation: '' })
  let token = ''
  const isUsable = ref(false)
  const isDone = ref(false)
  const result = ref<HTMLElement | null>(null)

  // Watched: a second link opened in the same tab changes the hash only.
  watch(
    () => route.hash,
    (hash) => {
      if (!hash && token) return // our own replace, below
      token = new URLSearchParams(hash.slice(1)).get('token') ?? ''
      isUsable.value = token.length === 43
      isDone.value = false
      // A broken link: the message has the focus as soon as the page shows it (RGAA 7.5).
      if (!isUsable.value) void show(isUsable, false)
      // The token leaves the address bar and the history. Not history.replaceState: the router would write it back.
      void router.replace(route.path)
    },
    { immediate: true },
  )

  /** The form is gone: the focus goes to the text that replaces it (RGAA 7.5, 10.7). */
  async function show(state: typeof isDone, value: boolean) {
    state.value = value
    await nextTick()
    result.value?.focus()
  }

  async function save() {
    if (form.newPassword !== form.confirmation)
      throw new Error(
        'Nouveau mot de passe, une deuxième fois : les deux mots de passe sont différents.',
      )
    try {
      await authApi.resetPassword(token, form.newPassword)
    } catch (e) {
      if (apiErrorCode(e) === 'RESET_LINK_INVALID') return show(isUsable, false)
      throw new Error(apiErrorMessage(e, 'Impossible de changer le mot de passe.'))
    }
    // The API ended every session of the account; this browser may have the one of another account.
    await auth.fetchMe()
    await show(isDone, true)
  }
</script>

<template>
  <div class="content">
    <h1 class="title">Choisir un nouveau mot de passe</h1>

    <!-- Always in the page, so that screen readers announce the change of its text. -->
    <p role="status" ref="result" tabindex="-1">
      <template v-if="isDone">Votre mot de passe est changé. Vous pouvez vous connecter.</template>
      <template v-else-if="!isUsable"
        >Ce lien ne marche pas : il est incomplet, trop vieux ou déjà utilisé.</template
      >
    </p>

    <p v-if="isDone"><RouterLink to="/connexion">Se connecter</RouterLink></p>
    <p v-else-if="!isUsable">
      Ouvrez de nouveau le lien de l'e-mail, ou
      <RouterLink to="/mot-de-passe-oublie">demandez un nouveau lien</RouterLink>.
    </p>
    <BaseForm v-else title="Nouveau mot de passe" submitLabel="Enregistrer" :action="save">
      <ElementForm
        title="Nouveau mot de passe (12 caractères au moins)"
        type="password"
        autocomplete="new-password"
        v-model="form.newPassword"
        obligatory
      />
      <ElementForm
        title="Nouveau mot de passe, une deuxième fois"
        type="password"
        autocomplete="new-password"
        v-model="form.confirmation"
        obligatory
      />
    </BaseForm>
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
