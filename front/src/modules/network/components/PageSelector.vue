<script setup lang="ts">
  import CustomButton from '@/modules/basic/CustomButton.vue'

  defineProps<{ page: number; hasNext: boolean }>()
  defineEmits<{ (e: 'prev'): void; (e: 'next'): void }>()
</script>

<template>
  <nav class="page-selector" aria-label="Pagination">
    <CustomButton variant="white" @click="$emit('prev')" :disabled="page <= 1">
      Précédent
    </CustomButton>
    <span>Page {{ page }}</span>
    <CustomButton variant="white" @click="$emit('next')" :disabled="!hasNext">
      Suivant
    </CustomButton>
  </nav>
</template>
