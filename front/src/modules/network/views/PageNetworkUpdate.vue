<script setup lang="ts">
  import { onServerPrefetch, onMounted } from 'vue'
  import { useRoute } from 'vue-router'
  import FormNetwork from '../components/FormNetwork.vue'

  import { useNetworkStore } from '../store'
  import { storeToRefs } from 'pinia'
  import CustomButton from '@/modules/basic/CustomButton.vue'

  const store = useNetworkStore()
  const { currentNetwork } = storeToRefs(store)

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
</script>
<template>
  <div class="content">
    <RouterLink :to="`/network/${id}`">
      <CustomButton variant="white">Retour à la liste</CustomButton>
    </RouterLink>
    <h1 class="title">Modifier un réseau</h1>
    <FormNetwork
      :type="'update'"
      :name="currentNetwork?.name"
      :location="currentNetwork?.location"
      :description="currentNetwork?.description"
      :imageUrl="currentNetwork?.imageUrl"
      :id="id"
    />
  </div>
</template>
