<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import { apiErrorMessage } from '@/config/axios'
  import { useAuthStore } from '@/modules/auth/store'
  import { messageApi } from '@/modules/message/services/message.api'
  import type { MessageDto } from '@/modules/message/types'
  import OpenDeliveries from '../components/OpenDeliveries.vue'

  // Inventory C5: by network, the current deliveries, my purchases and the messages.
  const SHOWN = 3
  const auth = useAuthStore()
  const messages = ref<MessageDto[]>([])
  const failure = ref('')

  // A candidate is not a member yet: the API gives them no delivery.
  const networks = computed(() =>
    (auth.user?.memberships ?? []).filter((m) => m.roles.some((r) => r !== 'CANDIDATE')),
  )
  /** The most recent ones; the others are on the page « Messages ». */
  const messagesOf = (networkId: number | null) =>
    messages.value.filter((m) => m.networkId === networkId).slice(0, SHOWN)

  onMounted(async () => {
    try {
      messages.value = await messageApi.list()
    } catch (e) {
      // The deliveries stay usable without the messages.
      failure.value = apiErrorMessage(e, 'Les messages ne se chargent pas. Rechargez la page.')
    }
  })
</script>

<template>
  <div class="content">
    <h1>Mes commandes</h1>
    <p v-if="failure" role="alert" class="error">{{ failure }}</p>
    <section v-if="messagesOf(null).length" aria-labelledby="messages-generaux">
      <h2 id="messages-generaux">Messages à tout le monde</h2>
      <ul>
        <li v-for="m in messagesOf(null)" :key="m.id">
          <strong>{{ m.title }}</strong>
          <p>{{ m.text }}</p>
        </li>
      </ul>
    </section>
    <p v-if="messages.length"><RouterLink to="/messages">Voir tous les messages</RouterLink></p>

    <p><RouterLink to="/mes-achats">Voir l'historique de mes achats</RouterLink></p>

    <p v-if="!networks.length">
      Vous n'êtes membre d'aucun réseau.
      <RouterLink to="/network">Choisissez un réseau à rejoindre</RouterLink>.
    </p>
    <OpenDeliveries
      v-for="m in networks"
      :key="m.networkId"
      :membership="m"
      :messages="messagesOf(m.networkId)"
    />
  </div>
</template>

<style scoped>
  .content {
    width: 100%;
    max-width: 48rem;
    margin: 0 auto;
    overflow-wrap: anywhere;
  }

  .content :deep(.custom-button) {
    padding-inline: 1.5rem;
  }

  ul {
    padding: 0;
    list-style: none;
  }

  /* Plain text: the line breaks of the author are kept. */
  li p {
    margin-top: 0;
    white-space: pre-line;
  }

  a {
    color: var(--color-primary);
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
