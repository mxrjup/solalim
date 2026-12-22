<script setup lang="ts">
  import { reactive } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'
  import { parityEnabled } from '@/config/features'
  import { nextPage } from '../nextPage'
  import { useAuthStore } from '../store'

  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()

  const form = reactive({ email: '', password: '' })

  async function login() {
    const user = await auth.login(form.email, form.password)
    await router.push(user.mustChangePassword ? '/mot-de-passe' : nextPage(route))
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
      Pas encore de compte ?
      <!-- The page asked for is kept: a visitor who wants to join a network comes back to it. -->
      <RouterLink v-if="parityEnabled" :to="{ path: '/inscription', query: route.query }"
        >Créer un compte</RouterLink
      >
      <template v-else>Un administrateur de votre région le crée pour vous.</template>
      <RouterLink v-if="parityEnabled" to="/mot-de-passe-oublie">Mot de passe oublié ?</RouterLink>
      <template v-else>Mot de passe oublié ? Demandez-en un nouveau à un administrateur.</template>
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

  a {
    color: var(--color-primary);
  }
</style>
