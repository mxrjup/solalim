<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage } from '@/config/axios'
  import { pageApi } from '../services/page.api'
  import { useAuthStore } from '@/modules/auth/store'
  import { can } from '@/modules/auth/permissions'
  import { HOME_SLUG, LEGAL_SLUG, linkOf, type PageSummaryDto } from '../types'

  // Inventory V7: free pages, with a search in their titles and texts.
  const pages = ref<PageSummaryDto[]>([])
  const search = ref('')
  const failure = ref('')
  const isLoading = ref(true)
  const auth = useAuthStore()

  const count = computed(() => {
    if (isLoading.value) return 'Chargement...'
    if (failure.value) return ''
    const n = pages.value.length
    return n ? `${n} page${n > 1 ? 's' : ''}` : 'Aucune page'
  })

  let lastCall = 0

  async function load() {
    const call = ++lastCall
    isLoading.value = true
    failure.value = ''
    let found: PageSummaryDto[] = []
    let message = ''
    try {
      found = await pageApi.list(search.value.trim() || undefined)
    } catch (e) {
      message = apiErrorMessage(e, 'Impossible de charger les pages. Réessayez.')
    }
    // A later search answers for itself: this older answer is dropped.
    if (call !== lastCall) return
    pages.value = found
    failure.value = message
    isLoading.value = false
  }

  onMounted(load)
</script>

<template>
  <div class="content">
    <h1>Pages d'information</h1>
    <div v-if="can(auth.user, 'editPages')" class="actions">
      <CustomButton variant="green" to="/nouvelle-page">Créer une page</CustomButton>
      <CustomButton variant="white" :to="`/pages/${HOME_SLUG}/modifier`">
        Modifier le texte d'accueil
      </CustomButton>
      <CustomButton variant="white" :to="`/pages/${LEGAL_SLUG}/modifier`">
        Modifier les mentions légales
      </CustomButton>
    </div>
    <form role="search" aria-label="Pages d'information" class="search" @submit.prevent="load">
      <label for="page-search">Rechercher dans les pages</label>
      <input
        id="page-search"
        v-model="search"
        type="search"
        maxlength="100"
        autocomplete="off"
        aria-describedby="page-search-hint"
      />
      <CustomButton type="submit" variant="green">Rechercher</CustomButton>
      <p id="page-search-hint" class="hint">Un mot du titre ou du texte.</p>
    </form>
    <p role="status">{{ count }}</p>
    <p v-if="failure" role="alert" class="error">{{ failure }}</p>
    <ul v-if="pages.length">
      <li v-for="page in pages" :key="page.slug">
        <RouterLink :to="linkOf(page.slug, !!auth.user)">{{ page.title }}</RouterLink>
      </li>
    </ul>
  </div>
</template>

<style scoped>
  .content {
    width: 100%;
    max-width: 48rem;
    margin: 0 auto;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-4);
    margin-bottom: var(--space-6);
  }

  .search {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-4);
  }

  .content :deep(.custom-button) {
    padding-inline: 1.5rem;
  }

  input {
    flex: 1 1 12rem;
    min-width: 0;
    padding: 0.5rem;
    font: inherit;
  }

  .hint {
    flex-basis: 100%;
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--font-size-sm);
  }

  li {
    margin-bottom: var(--space-2);
  }

  a {
    color: var(--color-primary);
  }

  .error {
    color: var(--color-error);
    font-weight: 600;
  }
</style>
