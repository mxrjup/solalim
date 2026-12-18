<script setup lang="ts">
  import { onMounted } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { storeToRefs } from 'pinia'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import FormNetwork from '../components/FormNetwork.vue'
  import { useNetworkStore } from '../store'
  import { useAuthStore } from '@/modules/auth/store'
  import { can } from '@/modules/auth/permissions'

  const store = useNetworkStore()
  const { currentNetwork, isLoading, error } = storeToRefs(store)
  const id = Number(useRoute().params.id)

  const router = useRouter()
  const auth = useAuthStore()

  // The router knows only the id: once the region is known, a regional admin out of it gets the 403 page.
  onMounted(async () => {
    await store.fetchNetwork(id)
    const network = currentNetwork.value
    if (
      network?.id === id &&
      !can(auth.user, 'editNetwork', id, network.commune?.region.code ?? null)
    )
      await router.replace('/interdit')
  })
</script>

<template>
  <div class="content">
    <CustomButton variant="white" :to="`/network/${id}`">Retour au réseau</CustomButton>
    <h1 class="title">Modifier un réseau</h1>
    <div v-if="isLoading">Chargement...</div>
    <div v-else-if="error" role="alert">{{ error }}</div>
    <!-- Mount the form only with this network loaded: it copies its values once. -->
    <FormNetwork v-else-if="currentNetwork?.id === id" :network="currentNetwork" />
  </div>
</template>
