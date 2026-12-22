<script setup lang="ts">
  import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
  import { useRoute } from 'vue-router'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import RichText from '@/modules/basic/RichText.vue'
  import { apiErrorMessage, isNotFound } from '@/config/axios'
  import { useAuthStore } from '@/modules/auth/store'
  import { setPageTitle } from '@/router/pageTitle'
  import { mayEditProducer } from '../rights'
  import { producerApi } from '../services/producer.api'
  import type { ProducerDto } from '../types'

  // Inventory P6 and G17: what a producer says about their farm, public.
  const id = Number(useRoute().params.id)
  const auth = useAuthStore()
  const producer = ref<ProducerDto | null>(null)
  const failure = ref('')
  const missing = ref(false)
  const title = ref<HTMLElement>()
  let isLeft = false

  const name = computed(() => `${producer.value?.firstName} ${producer.value?.lastName}`)

  async function load() {
    failure.value = ''
    try {
      producer.value = await producerApi.get(id)
      // A late answer never renames the next page.
      if (!isLeft) setPageTitle(name.value)
    } catch (e) {
      missing.value = isNotFound(e)
      failure.value = apiErrorMessage(e, 'Impossible de charger la fiche. Réessayez.', {
        404: "Ce producteur n'existe pas, ou vous n'avez pas accès à sa fiche.",
      })
    }
  }
  onMounted(load)

  /** The button goes away during the call: the focus goes to the title (RGAA 12.8). */
  function retry() {
    title.value?.focus()
    return load()
  }
  onBeforeUnmount(() => (isLeft = true))
</script>

<template>
  <div class="content">
    <h1 ref="title" tabindex="-1">{{ producer ? name : "Fiche d'un producteur" }}</h1>
    <template v-if="failure">
      <p role="alert" class="error">{{ failure }}</p>
      <CustomButton v-if="!missing" variant="white" @click="retry">Réessayer</CustomButton>
    </template>
    <p v-else-if="!producer" role="status">Chargement...</p>

    <template v-else>
      <img v-if="producer.imageUrl" :src="producer.imageUrl" alt="" width="300" height="300" />
      <RichText v-if="producer.description" :html="producer.description" />
      <p v-else>Ce producteur n'a pas encore écrit sa présentation.</p>

      <h2>Ses réseaux</h2>
      <ul>
        <li v-for="n in producer.networks" :key="n.id">
          <RouterLink :to="`/network/${n.id}`">{{ n.name }}</RouterLink>
        </li>
      </ul>

      <CustomButton
        v-if="mayEditProducer(auth.user, producer)"
        variant="white"
        :to="`/producteurs/${id}/modifier`"
        >Modifier la fiche</CustomButton
      >
    </template>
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

  img {
    max-width: 100%;
    height: auto;
    border-radius: var(--radius-lg);
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
