<script setup lang="ts">
  import { reactive } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'
  import { useAuthStore } from '../store'

  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()

  const form = reactive({ email: '', password: '' })

  /** Page asked before the login, only if it is a page of this site. */
  function nextPage(): string {
    const redirect = route.query.redirect
    // "//x" and "/\\x" would leave the site.
    return typeof redirect === 'string' && /^\/(?![/\\])/.test(redirect) ? redirect : '/'
  }

  async function login() {
    const user = await auth.login(form.email, form.password)
    await router.push(user.mustChangePassword ? '/mot-de-passe' : nextPage())
  }
</script>

<template>
  <div class="content">
    <h1 class="title">Connexion</h1>
    <BaseForm title="Se connecter" submitLabel="Se connecter" :action="login">
      <ElementForm
        title="Adresse e-mail"
        type="email"
        autocomplete="email"
        v-model="form.email"
        :obligatory="true"
      />
      <ElementForm
        title="Mot de passe"
        type="password"
        autocomplete="current-password"
        v-model="form.password"
        :obligatory="true"
      />
    </BaseForm>
    <p class="note">
      Pas encore de compte ? Un administrateur de votre région le crée pour vous. Mot de passe
      oublié ? Demandez-en un nouveau à un administrateur.
    </p>
  </div>
</template>

<style scoped>
  .content {
    max-width: 32rem;
    width: 100%;
    margin: 0 auto;
  }
  .note {
    margin-top: var(--space-4);
  }
</style>
