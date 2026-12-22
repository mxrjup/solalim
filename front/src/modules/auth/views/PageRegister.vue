<script setup lang="ts">
  import { reactive } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'
  import { nextPage } from '../nextPage'
  import { useAuthStore } from '../store'

  // Inventory V4: the account is open at once, with the login.
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()

  const form = reactive({ firstName: '', lastName: '', email: '', phone: '', password: '' })
  const confirmation = reactive({ password: '' })

  async function register() {
    if (form.password !== confirmation.password)
      throw new Error('Mot de passe, une deuxième fois : les deux mots de passe sont différents.')
    await auth.register({ ...form })
    await router.push(nextPage(route))
  }
</script>

<template>
  <div class="content">
    <h1 class="title">Inscription</h1>
    <p>
      Déjà un compte ?
      <RouterLink :to="{ path: '/connexion', query: route.query }">Se connecter</RouterLink>
    </p>
    <BaseForm title="Votre compte" submitLabel="Créer mon compte" :action="register">
      <ElementForm title="Prénom" autocomplete="given-name" v-model="form.firstName" obligatory />
      <ElementForm title="Nom" autocomplete="family-name" v-model="form.lastName" obligatory />
      <ElementForm
        title="Adresse e-mail (par exemple nom@exemple.fr)"
        type="email"
        autocomplete="email"
        v-model="form.email"
        obligatory
      />
      <ElementForm
        title="Téléphone (par exemple 06 12 34 56 78)"
        autocomplete="tel"
        v-model="form.phone"
      />
      <ElementForm
        title="Mot de passe (12 caractères au moins)"
        type="password"
        autocomplete="new-password"
        v-model="form.password"
        obligatory
      />
      <ElementForm
        title="Mot de passe, une deuxième fois"
        type="password"
        autocomplete="new-password"
        v-model="confirmation.password"
        obligatory
      />
    </BaseForm>
    <p>
      Pourquoi ces informations ? Lisez la
      <RouterLink to="/privacy">politique de confidentialité</RouterLink>.
    </p>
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
