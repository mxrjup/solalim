<script setup lang="ts">
  import { onMounted, ref } from 'vue'
  import { useAuthStore } from '@/modules/auth/store'
  import { can } from '@/modules/auth/permissions'
  import type { MyRankDto } from '../history'
  import { historyApi } from '../services/history.api'
  import { priceText } from '../types'

  // Inventory C10: my rank among the buyers, on the page « Mon compte ».
  const auth = useAuthStore()
  const mine = ref<MyRankDto | null>(null)
  const hasFailed = ref(false)

  onMounted(async () => {
    try {
      mine.value = await historyApi.myRank()
    } catch {
      hasFailed.value = true
    }
  })
</script>

<template>
  <section aria-labelledby="mes-achats-titre">
    <h2 id="mes-achats-titre">Mes achats</h2>
    <p v-if="hasFailed" role="alert" class="error">
      Votre rang n'a pas pu être lu. Rechargez la page.
    </p>
    <p v-else-if="!mine">Chargement...</p>
    <p v-else-if="mine.rank === null">
      Vous n'avez pas encore de rang : le classement compte les commandes gelées et terminées.
    </p>
    <p v-else>
      Votre rang dans le classement des acheteurs : <strong>{{ mine.rank }}</strong>. Total de vos
      achats : {{ priceText(mine.totalCents) }} €. Seules les commandes gelées et terminées
      comptent.
    </p>
    <p><RouterLink to="/mes-achats">Voir l'historique de mes achats</RouterLink></p>
    <p v-if="can(auth.user, 'readRanking')">
      <RouterLink to="/classement">Voir le classement de tous les acheteurs</RouterLink>
    </p>
  </section>
</template>

<style scoped>
  a {
    color: var(--color-primary);
  }

  .error {
    color: var(--color-error);
    font-weight: 600;
  }
</style>
