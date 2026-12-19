<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import PageSelector from '@/modules/network/components/PageSelector.vue'
  import { userApi } from '../services/user.api'
  import { roleOf, scopeOf, stateOf } from '../roles'
  import type { UserDto } from '../types'

  // The back gives only the accounts of the caller's perimeter (ADR 0005, section 7).
  const users = ref<UserDto[]>([])
  const page = ref(1)
  const total = ref(0)
  const pageSize = ref(10)
  const isLoading = ref(false)
  const error = ref('')
  const hasNext = computed(() => page.value * pageSize.value < total.value)

  let lastCall = 0

  async function load(n: number) {
    // Only the last call writes: quick clicks on Suivant do not mix two pages.
    const call = ++lastCall
    isLoading.value = true
    error.value = ''
    try {
      const result = await userApi.getPage(n)
      if (call !== lastCall) return
      users.value = result.items
      total.value = result.total
      pageSize.value = result.pageSize
      page.value = n
    } catch {
      if (call !== lastCall) return
      users.value = []
      total.value = 0
      error.value = 'Erreur lors du chargement des comptes.'
    } finally {
      if (call === lastCall) isLoading.value = false
    }
  }

  onMounted(() => load(1))
</script>

<template>
  <div class="page-users">
    <h1>Comptes</h1>
    <CustomButton variant="white" to="/comptes/nouveau">Créer un compte</CustomButton>
    <p role="status">
      <!-- The page number is read out too, so a screen reader hears the page change (RGAA 7.1). -->
      {{
        isLoading
          ? 'Chargement...'
          : error
            ? ''
            : `${total} compte${total > 1 ? 's' : ''}, page ${page}`
      }}
    </p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <!-- Focusable: a keyboard user can scroll the table on a phone. -->
    <div
      v-else-if="users.length"
      class="table-wrapper"
      tabindex="0"
      role="region"
      aria-label="Tableau des comptes, défilant"
    >
      <table>
        <caption>
          Comptes que vous gérez, page
          {{
            page
          }}
        </caption>
        <thead>
          <tr>
            <th scope="col">Nom</th>
            <th scope="col">Adresse e-mail</th>
            <th scope="col">Rôle</th>
            <th scope="col">Régions ou réseaux</th>
            <th scope="col">État</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="user in users" :key="user.id">
            <th scope="row">
              <RouterLink :to="`/comptes/${user.id}`">
                {{ user.firstName }} {{ user.lastName }}
              </RouterLink>
            </th>
            <td>{{ user.email }}</td>
            <td>{{ roleOf(user) }}</td>
            <td>{{ scopeOf(user) }}</td>
            <td>{{ stateOf(user) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-else-if="!isLoading">Aucun compte dans votre périmètre.</p>
    <PageSelector
      v-if="total > pageSize"
      :page="page"
      :has-next="hasNext"
      @prev="load(page - 1)"
      @next="load(page + 1)"
    />
  </div>
</template>

<style scoped>
  .page-users {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1rem;
    padding: 0 1rem;
  }

  /* A wide table scrolls inside its box on a phone, the page does not (RGAA 10.11). */
  .table-wrapper {
    max-width: 100%;
    overflow-x: auto;
  }

  .table-wrapper:focus-visible {
    outline: 3px solid var(--color-focus);
    outline-offset: 2px;
  }

  table {
    border-collapse: collapse;
  }

  caption {
    text-align: left;
    font-weight: bold;
    margin-bottom: 0.5rem;
  }

  th,
  td {
    border: 1px solid #767676;
    padding: 0.5rem;
    text-align: left;
  }

  thead th {
    background: var(--color-1);
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
