<script setup lang="ts">
  import { nextTick, reactive, ref } from 'vue'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'
  import { useAuthStore } from '../store'

  const auth = useAuthStore()

  // Read once: after the change, the store says false.
  const isFirstLogin = auth.user?.mustChangePassword ?? false
  const form = reactive({ currentPassword: '', newPassword: '', confirmation: '' })
  const isDone = ref(false)
  const confirmation = ref<HTMLElement | null>(null)

  async function save() {
    if (form.newPassword !== form.confirmation)
      throw new Error('Les deux nouveaux mots de passe ne sont pas identiques.')
    await auth.changePassword(form.currentPassword, form.newPassword)
    isDone.value = true
    // The form is gone: the focus goes to the confirmation (RGAA 7.5, 10.7).
    await nextTick()
    confirmation.value?.focus()
  }
</script>

<template>
  <div class="content">
    <h1 class="title">Changer mon mot de passe</h1>

    <!-- Always in the page, so that screen readers announce the change of its text. -->
    <p role="status" ref="confirmation" tabindex="-1">
      {{ isDone ? 'Votre mot de passe est changé.' : '' }}
    </p>

    <div v-if="isDone">
      <ul class="links">
        <li v-if="isFirstLogin">
          <RouterLink to="/aide#decouvrir">Découvrir l'application</RouterLink>
        </li>
        <li><RouterLink to="/">Aller à l'accueil</RouterLink></li>
      </ul>
    </div>

    <template v-else>
      <p v-if="isFirstLogin">
        Votre mot de passe est temporaire. Choisissez votre propre mot de passe pour continuer.
      </p>
      <BaseForm title="Nouveau mot de passe" submitLabel="Enregistrer" :action="save">
        <ElementForm
          title="Mot de passe actuel"
          type="password"
          autocomplete="current-password"
          v-model="form.currentPassword"
          :obligatory="true"
        />
        <ElementForm
          title="Nouveau mot de passe (12 caractères au moins)"
          type="password"
          autocomplete="new-password"
          v-model="form.newPassword"
          :obligatory="true"
        />
        <ElementForm
          title="Nouveau mot de passe, une deuxième fois"
          type="password"
          autocomplete="new-password"
          v-model="form.confirmation"
          :obligatory="true"
        />
      </BaseForm>
    </template>
  </div>
</template>

<style scoped>
  .content {
    max-width: 32rem;
    width: 100%;
    margin: 0 auto;
  }
  .links {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
</style>
