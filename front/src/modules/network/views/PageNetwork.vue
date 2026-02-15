<script setup lang="ts">
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import NetworkList from '../components/NetworkList.vue'
</script>

<template>
  <div class="page-network">
    <h1>Liste des Réseaux</h1>
    <RouterLink to="/network/create">
      <CustomButton variant="white">Créer un réseau</CustomButton>
    </RouterLink>
    <NetworkList />
  </div>
</template>
