<script setup lang="ts">
  import { computed } from 'vue'
  import { useRoute } from 'vue-router'
  import MessageBoard from '../components/MessageBoard.vue'

  // Two routes: `/messages` (all my networks) and `/network/:id/messages` (one network, where its
  // managers and producers write). Vue keeps this page from one to the other: the key starts a new
  // board, so a late answer never lands on the other page.
  const route = useRoute()
  const networkId = computed(() => (route.params.id ? Number(route.params.id) : null))
</script>

<template>
  <MessageBoard :key="networkId ?? 'all'" :network-id="networkId" />
</template>
