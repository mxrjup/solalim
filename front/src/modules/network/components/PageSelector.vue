<script setup lang="ts">
  import { nextTick, ref, watch } from 'vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'

  const props = defineProps<{ page: number; hasNext: boolean }>()
  defineEmits<{ (e: 'prev'): void; (e: 'next'): void }>()

  const nav = ref<HTMLElement>()
  // A button that becomes disabled drops the focus: give it to the other one (RGAA 7.3).
  // The watch runs before the DOM update, so it still sees where the focus was.
  watch(
    () => `${props.page <= 1}-${props.hasNext}`,
    async () => {
      if (!nav.value?.contains(document.activeElement)) return
      await nextTick()
      const [prev, next] = nav.value?.querySelectorAll('button') ?? []
      // Some browsers move the focus to the body, others leave it on the disabled button.
      const focused = document.activeElement
      if (focused !== document.body && !(focused as HTMLButtonElement | null)?.disabled) return
      ;(next?.disabled ? prev : next)?.focus()
    },
  )
</script>

<template>
  <nav ref="nav" class="page-selector" aria-label="Pagination">
    <CustomButton variant="white" @click="$emit('prev')" :disabled="page <= 1">
      Précédent
    </CustomButton>
    <!-- Read out when it changes (RGAA 7.5). Not role="status": a page keeps one such element, its own. -->
    <span aria-live="polite" aria-atomic="true">Page {{ page }}</span>
    <CustomButton variant="white" @click="$emit('next')" :disabled="!hasNext">
      Suivant
    </CustomButton>
  </nav>
</template>

<style scoped>
  .page-selector {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  .page-selector span {
    white-space: nowrap;
  }

  /* The wide buttons do not fit side by side on a phone. "nav" wins over the padding set by some pages. */
  @media (max-width: 768px) {
    nav.page-selector .custom-button {
      padding-inline: 0.75rem;
    }
  }
</style>
