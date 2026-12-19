<script setup lang="ts">
  import { ref } from 'vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'

  defineProps<{ password: string; expiresAt: string | null }>()
  const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { dateStyle: 'long' })
  const copied = ref('')

  async function copy(password: string) {
    try {
      await navigator.clipboard.writeText(password)
      copied.value = 'Mot de passe copié.'
    } catch {
      copied.value = 'La copie a échoué : sélectionnez le mot de passe et copiez-le à la main.'
    }
  }
</script>

<template>
  <p>
    Mot de passe temporaire{{ expiresAt ? `, valable jusqu’au ${day(expiresAt)}` : '' }} :
  </p>
  <p class="password">{{ password }}</p>
  <p>
    <strong>Ce mot de passe ne sera plus affiché.</strong> Donnez-le à la personne. À sa prochaine
    connexion, elle choisit son propre mot de passe.
  </p>
  <CustomButton variant="green" @click="copy(password)">Copier le mot de passe</CustomButton>
  <p role="status">{{ copied }}</p>
</template>

<style scoped>
  .password {
    font-family: monospace;
    font-size: 1.5rem;
    letter-spacing: 0.1em;
    padding: 0.5rem;
    border: 2px solid #333;
    border-radius: 8px;
    user-select: all;
  }
</style>
