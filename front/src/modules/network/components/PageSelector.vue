<script setup lang="ts">
  import { nextTick, ref, watch } from 'vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'

  const props = defineProps<{ page: number; hasNext: boolean }>()
  defineEmits<{ (e: 'prev'): void; (e: 'next'): void }>()

  const nav = ref<HTMLElement>()
  // A button that becomes disabled drops the focus to the page body: give it to the other one (RGAA 7.3).
  watch(
    () => [props.page <= 1, !props.hasNext],
    async ([first, last]) => {
      await nextTick()
      const [prev, next] = nav.value?.querySelectorAll('button') ?? []
      // Some browsers move the focus to the body, others leave it on the disabled button.
      const lost = (b?: HTMLButtonElement) =>
        document.activeElement === document.body || document.activeElement === b
      if (last && !first && lost(next)) prev?.focus()
      else if (first && !last && lost(prev)) next?.focus()
    },
  )
</script>

<template>
  <nav ref="nav" class="page-selector" aria-label="Pagination">
    <CustomButton variant="white" @click="$emit('prev')" :disabled="page <= 1">
      Précédent
    </CustomButton>
    <span>Page {{ page }}</span>
    <CustomButton variant="white" @click="$emit('next')" :disabled="!hasNext">
      Suivant
    </CustomButton>
  </nav>
</template>
