<script setup lang="ts">
  import { onMounted, onServerPrefetch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { storeToRefs } from 'pinia'
  import { useNetworkStore } from '../store'
  import CustomButton from '@/modules/basic/CustomButton.vue'

  const store = useNetworkStore()
  const router = useRouter()
  const { currentNetwork, isLoading, error } = storeToRefs(store)

  const route = useRoute()
  const id = Number(route.params.id || 0)

  const loadPage = async (id: number) => {
    await store.fetchNetwork(id)
  }

  onServerPrefetch(async () => {
    await loadPage(id)
  })

  onMounted(async () => {
    await loadPage(id)
  })

  async function deleteNetwork(id: number) {
    await store.deleteNetwork(id)
    router.push('/network')
  }
</script>
<template>
  <div></div>
  <div class="content">
    <RouterLink to="/network">
      <CustomButton variant="white">Retour à la liste</CustomButton>
    </RouterLink>
    <div v-if="isLoading">Chargement...</div>
    <div v-else-if="error" class="error">{{ error }}</div>
    <div v-else-if="currentNetwork" class="card">
      <img :src="currentNetwork.imageUrl" alt="logo" class="logo" />
      <h1 class="title">{{ currentNetwork.name }}</h1>
      <p class="location">{{ currentNetwork.location }}</p>

      <section class="section">
        <h3>Description</h3>
        <p class="description">{{ currentNetwork.description }}</p>
      </section>

      <section class="date">
        <h3>Date de création</h3>
        <p>{{ new Date(currentNetwork.createdAt).toLocaleDateString() }}</p>
      </section>

      <div class="button">
        <RouterLink :to="`/network/${currentNetwork.id}/edit`">
          <CustomButton variant="white">Modifier</CustomButton>
        </RouterLink>
        <CustomButton variant="red" @click="deleteNetwork(currentNetwork.id)"
          >Supprimer</CustomButton
        >
      </div>
    </div>
    <div v-else>Réseau introuvable.</div>
  </div>
</template>

<style scoped>
  .content {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .card {
    background: var(--color-1);
    border-radius: 1rem;
    padding: 1.5rem;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3);
    width: 80%;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .logo {
    width: 80%;
    height: 80%;
    object-fit: contain;
    margin-bottom: 1rem;
  }

  .title {
    margin: 0.25rem 0;
    text-align: center;
  }

  .location {
    margin: 0.25rem 0 1rem 0;
    color: #666;
    font-style: italic;
  }

  .section {
    width: 100%;
    margin-top: 1rem;
    text-align: left;
  }

  .description {
    white-space: pre-wrap;
    margin-top: 0.5rem;
    color: #222;
  }

  .error {
    color: red;
    font-weight: 600;
  }
</style>
