<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import PageSelector from '@/modules/network/components/PageSelector.vue'
  import { parityEnabled } from '@/config/features'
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
  // `search` is what is typed, `searched` what the shown pages answer to (the pages keep it).
  const search = ref('')
  const searched = ref('')
  const hasNext = computed(() => page.value * pageSize.value < total.value)

  let lastCall = 0

  async function load(n: number, q = searched.value) {
    // Only the last call writes: quick clicks on Suivant do not mix two pages.
    const call = ++lastCall
    isLoading.value = true
    error.value = ''
    try {
      const result = await userApi.getPage(n, q || undefined)
      if (call !== lastCall) return
      searched.value = q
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

  const find = () => load(1, search.value.trim())

  onMounted(() => load(1))
</script>

<template>
  <div class="page-users">
    <h1>Comptes</h1>
    <CustomButton variant="white" to="/comptes/nouveau">Créer un compte</CustomButton>
    <form v-if="parityEnabled" role="search" class="search" @submit.prevent="find">
      <label for="user-search">Rechercher un compte</label>
      <p id="user-search-hint" class="hint">Prénom, nom ou adresse e-mail.</p>
      <input
        id="user-search"
        v-model="search"
        type="search"
        maxlength="100"
        autocomplete="off"
        aria-describedby="user-search-hint"
      />
      <CustomButton type="submit" variant="green">Rechercher</CustomButton>
    </form>
    <!-- Reads out the new count when the search changes (RGAA 7.5). -->
    <p role="status">
      {{
        isLoading
          ? 'Chargement...'
          : error
            ? ''
            : `${total} compte${total > 1 ? 's' : ''}${searched ? ` trouvé${total > 1 ? 's' : ''}` : ''}`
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
    <p v-else-if="!isLoading">
      {{ searched ? 'Aucun compte ne correspond à la recherche.' : 'Aucun compte dans votre périmètre.' }}
    </p>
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

  .search {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    gap: 0.5rem;
  }

  .search label {
    font-weight: bold;
  }

  .search .hint {
    flex-basis: 100%;
    margin: 0;
    text-align: center;
  }

  .search input {
    padding: 0.4rem;
    font-size: 1rem;
    border-radius: 8px;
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
