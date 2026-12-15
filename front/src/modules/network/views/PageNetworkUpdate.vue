<script setup lang="ts">
  import { onMounted } from 'vue'
  import { useRoute } from 'vue-router'
  import { storeToRefs } from 'pinia'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import FormNetwork from '../components/FormNetwork.vue'
  import { useNetworkStore } from '../store'

  const store = useNetworkStore()
  const { currentNetwork, isLoading, error } = storeToRefs(store)
  const id = Number(useRoute().params.id)

  onMounted(() => store.fetchNetwork(id))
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
