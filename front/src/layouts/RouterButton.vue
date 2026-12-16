<script setup lang="ts">
  defineProps<{
    to: string
    img?: string
  }>()
</script>

<template>
  <RouterLink :to="to" class="router-button">
    <img v-if="img" :src="img" alt="" height="24" />
    <span class="text-content">
      <slot></slot>
    </span>
  </RouterLink>
</template>

<style scoped>
  img {
    margin-right: 0.5rem;
    height: 1.5rem;
  }

  .router-button {
    background-color: var(--color-primary-bg);
    color: var(--color-text);
    border: none;
    border-bottom: 3px solid transparent;
    padding: 0.5rem 1rem;
    border-radius: var(--radius-sm);
    cursor: pointer;
    transition: background-color 0.3s ease;
  }

  /* Hover: underline. Current page: bold text and a dark bar. Never a color alone (RGAA 3.1). */
  .router-button:hover {
    background-color: var(--color-surface);
    text-decoration: underline;
  }

  .router-button.router-link-exact-active {
    font-weight: var(--font-weight-bold);
    border-bottom-color: var(--color-text);
  }

  .router-button:focus-visible {
    outline: 3px solid var(--color-focus);
    outline-offset: 2px;
  }

  a {
    display: flex;
    align-items: center;
    flex-direction: row;
    margin-left: 1.5rem;
    text-decoration: none;
  }
</style>
