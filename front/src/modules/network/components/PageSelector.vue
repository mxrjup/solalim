<script setup lang="ts">
  import { storeToRefs } from 'pinia'
  import { useNetworkStore } from '../store'
  import CustomButton from '@/modules/basic/CustomButton.vue'

  const store = useNetworkStore()
  const { currentPage } = storeToRefs(store)
</script>

<template>
  <div class="page-selector">
    <CustomButton variant="white" @click="$emit('prev')" :disabled="currentPage <= 1"
      >Précédent</CustomButton
    >
    <span>Page {{ currentPage }}</span>
    <CustomButton variant="white" @click="$emit('next')">Suivant</CustomButton>
  </div>
</template>
