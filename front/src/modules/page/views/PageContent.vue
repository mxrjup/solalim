<script setup lang="ts">
  import { onMounted, ref, watch } from 'vue'
  import { useRoute } from 'vue-router'
  import RichText from '@/modules/basic/RichText.vue'
  import { apiErrorMessage, isNotFound } from '@/config/axios'
  import { setPageTitle } from '@/router/pageTitle'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { useAuthStore } from '@/modules/auth/store'
  import { can } from '@/modules/auth/permissions'
  import { pageApi } from '../services/page.api'
  import type { PageDto } from '../types'

  const slug = String(useRoute().params.slug)
  const auth = useAuthStore()
  const page = ref<PageDto | null>(null)
  const missing = ref(false)
  const failure = ref('')

  // A watcher stops with the page: a late answer never renames the next page.
  watch(page, (p) => p && setPageTitle(p.title))

  onMounted(async () => {
    try {
      page.value = await pageApi.get(slug)
    } catch (e) {
      // 400: the address holds characters no page name has.
      missing.value = isNotFound(e)
      if (!missing.value)
        failure.value = apiErrorMessage(e, 'Impossible de charger la page. Réessayez.', {
          400: "Cette page n'existe pas.",
        })
    }
  })
</script>

<template>
  <div class="content">
    <template v-if="page">
      <h1>{{ page.title }}</h1>
      <RichText :html="page.body" />
    </template>
    <template v-else>
      <h1>Page d'information</h1>
      <p v-if="missing" role="status">Cette page n'est pas encore publiée.</p>
      <p v-else-if="failure" role="alert" class="error">{{ failure }}</p>
      <p v-else role="status">Chargement...</p>
    </template>
    <CustomButton
      v-if="(page || missing) && can(auth.user, 'editPages')"
      variant="white"
      :to="`/pages/${slug}/modifier`"
    >
      {{ page ? 'Modifier cette page' : 'Écrire cette page' }}
    </CustomButton>
    <p><RouterLink to="/pages">Voir toutes les pages d'information</RouterLink></p>
  </div>
</template>

<style scoped>
  .content {
    width: 100%;
    max-width: 48rem;
    margin: 0 auto;
  }

  a {
    color: var(--color-primary);
  }

  .error {
    color: var(--color-error);
    font-weight: 600;
  }
</style>
