<script setup lang="ts">
  // With `to`, renders a link styled as a button (never a button inside a link).
  defineProps<{
    variant?: 'green' | 'red' | 'white'
    to?: string
    disabled?: boolean
    type?: 'button' | 'submit' | 'reset'
  }>()
</script>

<template>
  <RouterLink v-if="to" :to="to" :class="['custom-button', `variant--${variant ?? 'white'}`]">
    <slot></slot>
  </RouterLink>
  <button
    v-else
    :type="type ?? 'button'"
    :disabled="disabled"
    :class="['custom-button', `variant--${variant ?? 'white'}`]"
  >
    <slot></slot>
  </button>
</template>

<style scoped>
  .custom-button {
    padding: 0.6rem 5rem;
    border-radius: 1rem;
    border: 1px solid transparent;
    font: inherit;
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;
    transition:
      background-color 0.15s ease,
      transform 0.08s ease,
      box-shadow 0.15s ease;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .custom-button:hover {
    filter: brightness(0.97);
    transform: translateY(-1px);
  }

  .variant--green {
    background: var(--color-2);
    color: var(--color-text-inverse);
    box-shadow: 0 4px 10px rgba(34, 197, 94, 0.12);
  }

  .variant--red {
    background: var(--color-9);
    color: var(--color-text-inverse);
    box-shadow: 0 4px 10px rgba(239, 68, 68, 0.12);
  }

  .variant--white {
    background: var(--color-1);
    color: var(--color-2);
    border-color: var(--color-2);
    box-shadow: 0 4px 10px rgba(2, 6, 23, 0.04);
  }

  .custom-button[disabled],
  .custom-button[aria-disabled='true'] {
    opacity: 0.55;
    cursor: not-allowed;
    transform: none;
    filter: none;
    box-shadow: none;
  }
</style>
