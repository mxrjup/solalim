<script setup lang="ts">
  import Appfooter from './layouts/AppFooter.vue'
  import Appheader from './layouts/AppHeader.vue'
  import SupportBanner from './layouts/SupportBanner.vue'
</script>

<template>
  <div class="app-layout">
    <SupportBanner />
    <Appheader class="layout-header" />
    <main class="main-content">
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
