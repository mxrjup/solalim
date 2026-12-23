<script setup lang="ts">
  import { ref } from 'vue'
  import Appfooter from './layouts/AppFooter.vue'
  import Appheader from './layouts/AppHeader.vue'
  import SupportBanner from './layouts/SupportBanner.vue'

  const main = ref<HTMLElement>()
  // The router does not follow the link (a hash would reload nothing): the focus goes to <main> (RGAA 12.7).
  const skipToContent = () => main.value?.focus()
</script>

<template>
  <div class="app-layout">
    <a href="#contenu" class="jump-link" @click.prevent="skipToContent">Aller au contenu</a>
    <SupportBanner />
    <Appheader class="layout-header" />
    <main id="contenu" ref="main" tabindex="-1" class="main-content">
      <!-- A new path remounts the page, so a page reused for two URLs (account form) reloads. -->
      <RouterView :key="$route.path" />
    </main>
    <Appfooter class="layout-footer" />
  </div>
</template>

<style scoped>
  .app-layout {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
  }

  /* Out of the screen until it has the focus: the first stop of the keyboard on every page. */
  .jump-link {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 100;
    padding: var(--space-2) var(--space-4);
    background: var(--color-primary);
    color: var(--color-text-inverse);
    font-weight: bold;
    transform: translateY(-100%);
  }

  .jump-link:focus {
    transform: translateY(0);
    outline: var(--focus-ring);
    /* Inside the box: the link touches the top of the screen, an outer ring would be cut. */
    outline-offset: calc(-1 * var(--focus-ring-width));
  }

  .main-content {
    flex: 1;
    padding: 1rem;
    display: flex;
    flex-direction: column;
  }

  .layout-header {
    flex-shrink: 0;
    position: relative;
    z-index: 10;
    box-shadow:
      0 4px 6px -1px rgba(0, 0, 0, 0.1),
      0 2px 4px -1px rgba(0, 0, 0, 0.06);
  }

  .layout-footer {
    flex-shrink: 0;
    position: relative;
    z-index: 10;
    box-shadow: 0 -4px 6px -1px rgba(0, 0, 0, 0.1);
  }
</style>
