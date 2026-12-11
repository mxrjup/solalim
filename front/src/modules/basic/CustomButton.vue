<script setup lang="ts">
  import { computed } from 'vue'

  const props = defineProps<{
    variant?: 'green' | 'red' | 'white'
    disabled?: boolean
    type?: 'button' | 'submit' | 'reset'
  }>()

  const emit = defineEmits<{
    (e: 'click'): void
  }>()

  const variant = computed(() => props.variant ?? 'white')
  const disabled = computed(() => !!props.disabled)

  function onClick(e: MouseEvent) {
    if (disabled.value) {
      e.preventDefault()
      return
    }
    emit('click')
  }
</script>

<template>
  <button
    :type="props.type ?? 'button'"
    :class="['custom-button', `variant--${variant}`, { disabled: disabled }]"
    :aria-disabled="disabled"
    :disabled="disabled"
    @click="onClick"
  >
    <slot></slot>
  </button>
</template>

<style scoped>
  .custom-button {
    padding: 0.6rem 5rem;
    border-radius: 1rem;
    border: 1px solid transparent;
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color 0.15s ease,
      transform 0.08s ease,
      box-shadow 0.15s ease;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .variant--green {
    background: var(--color-2);
    color: var(--color-text-inverse);
    box-shadow: 0 4px 10px rgba(34, 197, 94, 0.12);
  }
  .variant--green:hover {
    filter: brightness(0.97);
    transform: translateY(-1px);
  }

  .variant--red {
    background: var(--color-9);
    color: var(--color-text-inverse);
    box-shadow: 0 4px 10px rgba(239, 68, 68, 0.12);
  }
  .variant--red:hover {
    filter: brightness(0.97);
    transform: translateY(-1px);
  }

  .variant--white {
    background: var(--color-1);
    color: var(--color-2);
    border-color: var(--color-2);
    box-shadow: 0 4px 10px rgba(2, 6, 23, 0.04);
  }
  .variant--white:hover {
    filter: brightness(0.995);
    transform: translateY(-1px);
  }

  .custom-button.disabled,
  .custom-button[disabled] {
    opacity: 0.55;
    cursor: not-allowed;
    pointer-events: none;
    transform: none;
    filter: none;
    box-shadow: none;
  }
</style>
