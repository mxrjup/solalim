<script setup lang="ts">
  import { onMounted, ref } from 'vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage } from '@/config/axios'
  import PageSelector from '@/modules/network/components/PageSelector.vue'
  import type { RankingPageDto } from '../history'
  import { historyApi } from '../services/history.api'
  import { priceText } from '../types'

  // Inventory A8: every buyer with a total, best first. National admin only.
  const ranking = ref<RankingPageDto | null>(null)
  const page = ref(1)
  const wantedPage = ref(1)
  const failure = ref('')
  const title = ref<HTMLElement>()
  let lastCall = 0

  async function load(wanted: number) {
    const call = ++lastCall
    wantedPage.value = wanted
    failure.value = ''
    try {
      const found = await historyApi.ranking(wanted)
      // A later click on « Suivant » answers for itself.
      if (call !== lastCall) return
      ranking.value = found
      page.value = wanted
    } catch (e) {
      if (call === lastCall)
        failure.value = apiErrorMessage(e, 'Impossible de charger le classement. Réessayez.')
    }
  }
  onMounted(() => load(1))

  function retry() {
    title.value?.focus()
    return load(wantedPage.value)
  }
</script>

<template>
  <div class="content">
    <h1 ref="title" tabindex="-1">Classement des acheteurs</h1>
    <p>
      Total des achats de chaque compte actif, dans les commandes gelées et terminées. Les comptes à
      égalité ont le même rang.
    </p>
    <p role="status">
      {{
        !ranking
          ? ''
          : ranking.total
            ? `${ranking.total} acheteur${ranking.total > 1 ? 's' : ''}`
            : 'Aucun acheteur dans le classement'
      }}
    </p>
    <template v-if="failure">
      <p role="alert" class="error">{{ failure }}</p>
      <CustomButton variant="white" @click="retry">Réessayer</CustomButton>
    </template>
    <p v-else-if="!ranking">Chargement...</p>
    <template v-if="ranking">
      <!-- After a failure, the table of the page before would be under the number of another request. -->
      <table v-if="!failure && ranking.items.length">
        <caption class="visually-hidden">
          Classement des acheteurs, page
          {{
            page
          }}
        </caption>
        <thead>
          <tr>
            <th scope="col">Rang</th>
            <th scope="col">Acheteur</th>
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in ranking.items" :key="r.userId">
            <td>{{ r.rank }}</td>
            <th scope="row">
              <RouterLink :to="`/comptes/${r.userId}`"
                >{{ r.firstName }} {{ r.lastName }}</RouterLink
              >
            </th>
            <td>{{ priceText(r.totalCents) }} €</td>
          </tr>
        </tbody>
      </table>
      <p v-else-if="!failure && ranking.total">Il n'y a plus d'acheteur sur cette page.</p>
      <!-- Also on an empty last page (an account deactivated meanwhile): the way back stays. -->
      <PageSelector
        v-if="wantedPage > 1 || ranking.total > ranking.pageSize"
        :page="wantedPage"
        :has-next="wantedPage * ranking.pageSize < ranking.total"
        @prev="load(wantedPage - 1)"
        @next="load(wantedPage + 1)"
      />
    </template>
  </div>
</template>

<style scoped>
  .content {
    width: 100%;
    max-width: 48rem;
    margin: 0 auto;
    overflow-wrap: anywhere;
  }

  .content :deep(.custom-button) {
    padding-inline: 1.5rem;
  }

  table {
    width: 100%;
    margin-bottom: var(--space-4);
    border-collapse: collapse;
  }

  th,
  td {
    padding: var(--space-2);
    border-bottom: 1px solid var(--color-border);
    text-align: left;
  }

  a {
    color: var(--color-primary);
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
