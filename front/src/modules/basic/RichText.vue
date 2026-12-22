<script setup lang="ts">
  // The only place that uses v-html (ADR 0008, section 9): give it only HTML cleaned by the back.
  defineProps<{ html: string }>()
</script>

<template>
  <div class="rich-text" v-html="html"></div>
</template>

<style scoped>
  .rich-text {
    line-height: 1.6;
    overflow-wrap: anywhere;
  }

  .rich-text :deep(a) {
    color: var(--color-primary);
    text-decoration: underline;
  }

  .rich-text :deep(blockquote) {
    margin-inline: 0;
    padding-left: var(--space-4);
    border-left: 4px solid var(--color-border);
  }
</style>
