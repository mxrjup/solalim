<script setup lang="ts">
  import FormNetwork from '../components/FormNetwork.vue'
</script>
<template>
  <div class="content">
    <h1 class="title">Ajouter un réseau</h1>
    <FormNetwork :type="'create'" />
  </div>
</template>
