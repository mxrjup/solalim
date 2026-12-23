<script setup lang="ts">
  import { onMounted, ref } from 'vue'
  import RichText from '@/modules/basic/RichText.vue'
  import { parityEnabled } from '@/config/features'
  import { pageApi } from '@/modules/page/services/page.api'
  import { LEGAL_SLUG, type PageDto } from '@/modules/page/types'

  // Never empty (inventory V7, anomaly 9): the text written by the national admin if there is one
  // (parity), else the default text below, with what the CIVAM still has to give marked clearly.
  const written = ref<PageDto | null>(null)
  // Nothing is shown while the written page loads, so the default text does not flash.
  const loading = ref(parityEnabled)

  onMounted(async () => {
    if (!parityEnabled) return
    // 404 or an error: the default text is shown.
    written.value = await pageApi.get(LEGAL_SLUG).catch(() => null)
    loading.value = false
  })
</script>

<template>
  <div class="content">
    <h1 v-if="loading">Mentions légales</h1>
    <template v-else-if="written">
      <h1>{{ written.title }}</h1>
      <RichText :html="written.body" />
    </template>
    <template v-else>
      <h1>Mentions légales</h1>
      <p>
        Les informations marquées <strong class="todo">[À compléter]</strong> doivent être données
        par le CIVAM avant la mise en service.
      </p>
      <h2>Éditeur du site</h2>
      <p>
        Solalim, plateforme de gestion de réseaux de producteurs et de consommateurs.
        <strong class="todo">[À compléter : nom ou raison sociale, forme juridique, adresse]</strong>
      </p>
      <h2>Directeur de la publication</h2>
      <p><strong class="todo">[À compléter : nom et fonction]</strong></p>
      <h2>Hébergeur</h2>
      <p><strong class="todo">[À compléter : nom, adresse et téléphone de l'hébergeur]</strong></p>
      <h2>Contact</h2>
      <p><strong class="todo">[À compléter : adresse e-mail ou postale de contact]</strong></p>
      <h2>Réalisation</h2>
      <p>
        Cette version du site est réalisée dans le cadre d'un projet de fin d'études de Polytech
        Montpellier, pour le Groupe ISIA et le CIVAM.
      </p>
      <h2>Données personnelles</h2>
      <p>
        Les données que le site garde, et vos droits, sont décrits dans la
        <RouterLink to="/privacy">politique de confidentialité</RouterLink>.
      </p>
    </template>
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
    text-decoration: underline;
  }

  .todo {
    background: var(--color-surface-alt);
    border: 1px dashed currentColor;
    padding: 0 0.25rem;
  }
</style>
