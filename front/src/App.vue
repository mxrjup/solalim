<script setup lang="ts">

import main from './assets/main.css';
import variable from './assets/variable.css';

import Appfooter from './layouts/footer.vue';
import Appheader from './layouts/header.vue';

</script>

<template>
    <div class = "app-layout">
      <Appheader />
      <RouterView />
      <Appfooter />
    </div>
</template>

<style scoped>
.app-layout {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

main {
  flex: 1; 
  padding: 1rem;
}
</style>