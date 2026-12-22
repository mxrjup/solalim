<script setup lang="ts">
  import { ref } from 'vue'
  import { useRouter } from 'vue-router'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { useAuthStore } from '@/modules/auth/store'

  // Support session (A6, ADR 0005 section 9): always visible while an admin sees the site as someone else.
  const auth = useAuthStore()
  const router = useRouter()
  const error = ref('')

  async function stop() {
    const seen = auth.user!.id
    error.value = ''
    try {
      await auth.stopImpersonation()
      window.location.assign(`/comptes/${seen}`)
    } catch (e) {
      error.value = (e as Error).message
      // The hour is over: the 401 closed the session (session.ts), and this banner with its message.
      if (!auth.user) await router.push('/connexion')
    }
  }
</script>

<template>
  <section v-if="auth.user?.impersonatedBy" class="banner" aria-label="Session de support">
    <p>
      Session de support : vous voyez Solalim comme
      <strong>{{ auth.user.firstName }} {{ auth.user.lastName }}</strong
      >. Vous pouvez lire, mais pas modifier. La session dure une heure au plus.
    </p>
    <CustomButton variant="white" @click="stop">Revenir à mon compte</CustomButton>
    <p v-if="error" role="alert" class="error">{{ error }}</p>
  </section>
</template>

<style scoped>
  .banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: var(--space-2) var(--space-4);
    padding: var(--space-2) var(--space-4);
    border-bottom: 3px solid #c00000;
    background: var(--color-surface);
    color: var(--color-text);
  }

  p {
    margin: 0;
  }

  .banner :deep(.custom-button) {
    padding-inline: 1.5rem;
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
