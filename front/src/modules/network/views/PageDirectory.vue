<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { storeToRefs } from 'pinia'
  import axios from 'axios'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage } from '@/config/axios'
  import { useNetworkStore } from '../store'
  import type { MembershipRole } from '@/modules/auth/types/AuthMeDto'
  import { memberApi } from '../services/member.api'
  import { subgroupApi } from '../services/subgroup.api'
  import type { DirectoryDto, DirectoryEntryDto } from '../types/MemberDto'
  import type { SubgroupDto } from '../types/SubgroupDto'

  // Inventory C14 (member view) and G14 (full view, by sub-group).
  const ROLE_LABELS: Record<MembershipRole, string> = {
    REFERENT: 'Référent du réseau',
    PRODUCER: 'Producteur',
    REGULATOR: 'Régulateur du sous-groupe',
    BUYER: 'Acheteur',
    CANDIDATE: 'Candidat',
  }

  const store = useNetworkStore()
  const { currentNetwork, isLoading, error } = storeToRefs(store)
  const id = Number(useRoute().params.id)
  const router = useRouter()

  const directory = ref<DirectoryDto | null>(null)
  const subgroups = ref<SubgroupDto[]>([])
  // '' = every sub-group. A string, because a select gives back a string.
  const filter = ref('')
  const failure = ref('')
  const isReading = ref(false)

  const full = computed(() => directory.value?.scope === 'FULL')
  const statusText = computed(() => {
    if (isReading.value) return 'Chargement...'
    if (!directory.value) return ''
    const count = directory.value.entries.length
    return count ? `${count} personne(s).` : 'Personne à afficher.'
  })
  const fullName = (e: DirectoryEntryDto) => `${e.firstName} ${e.lastName}`
  const subgroupName = (subgroupId: number | null) =>
    subgroups.value.find((s) => s.id === subgroupId)?.name

  onMounted(async () => {
    await store.fetchNetwork(id)
    if (currentNetwork.value?.id !== id) return
    // Sub-group names are a help only: the list stays usable without them.
    subgroupApi
      .list(id)
      .then((list) => (subgroups.value = list))
      .catch(() => undefined)
    await load()
  })

  async function load() {
    if (isReading.value) return
    isReading.value = true
    failure.value = ''
    try {
      directory.value = await memberApi.directory(
        id,
        filter.value ? Number(filter.value) : undefined,
      )
    } catch (e) {
      // A candidate or an account out of the network has no directory.
      if (axios.isAxiosError(e) && e.response?.status === 403) {
        await router.replace('/interdit')
        return
      }
      failure.value = apiErrorMessage(e, "Impossible de charger l'annuaire. Réessayez.")
    } finally {
      isReading.value = false
    }
  }
</script>

<template>
  <div class="content">
    <CustomButton variant="white" :to="`/network/${id}`">Retour au réseau</CustomButton>
    <h1 class="title">Annuaire du réseau</h1>
    <div v-if="isLoading" role="status">Chargement...</div>
    <div v-else-if="error" class="error" role="alert">{{ error }}</div>
    <div v-else-if="currentNetwork?.id === id" class="card">
      <p class="network">{{ currentNetwork.name }}</p>
      <p v-if="directory && !full">
        Les référents et les producteurs du réseau, et les régulateurs de votre sous-groupe.
      </p>

      <form v-if="full" class="filter" @submit.prevent="load">
        <label for="filtre-sous-groupe">Sous-groupe</label>
        <select id="filtre-sous-groupe" v-model="filter">
          <option value="">Tous les sous-groupes</option>
          <option v-for="s in subgroups" :key="s.id" :value="String(s.id)">{{ s.name }}</option>
        </select>
        <CustomButton variant="white" type="submit">Afficher</CustomButton>
      </form>

      <!-- Always in the page: a live region inserted with its text is not read out reliably. -->
      <p class="status" role="status">{{ statusText }}</p>
      <p v-if="failure" class="error" role="alert">{{ failure }}</p>
      <CustomButton v-if="failure && !directory" variant="white" @click="load"
        >Réessayer</CustomButton
      >

      <template v-if="directory">
        <ul v-if="directory.entries.length" class="list">
          <li v-for="e in directory.entries" :key="e.userId" class="item">
            <h2 class="name">
              {{ fullName(e) }}
              <span v-if="!e.active" class="tag">(compte arrêté)</span>
            </h2>
            <p>{{ e.roles.map((r) => ROLE_LABELS[r]).join(', ') }}</p>
            <p v-if="e.subgroupId !== null && subgroupName(e.subgroupId)">
              Sous-groupe : {{ subgroupName(e.subgroupId) }}
            </p>
            <p class="contact">
              <a :href="`mailto:${e.email}`">{{ e.email }}</a>
              <template v-if="e.phone">
                · <a :href="`tel:${e.phone.replace(/\s/g, '')}`">{{ e.phone }}</a>
              </template>
            </p>
            <p v-if="e.active && e.roles.includes('PRODUCER')">
              <RouterLink :to="`/producteurs/${e.userId}`">Fiche de {{ fullName(e) }}</RouterLink>
            </p>
            <p v-if="full">
              Dernier achat :
              {{
                e.lastPurchaseAt ? new Date(e.lastPurchaseAt).toLocaleDateString('fr-FR') : 'aucun'
              }}
            </p>
          </li>
        </ul>
      </template>
    </div>
  </div>
</template>

<style scoped>
  .content {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .card {
    background: var(--color-1);
    border-radius: 1rem;
    padding: 1.5rem;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3);
    width: min(48rem, 100% - 2rem);
  }

  .network {
    font-weight: 600;
    font-size: 1.2rem;
  }

  .filter {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
  }

  select {
    padding: 0.4rem;
    font: inherit;
    border-radius: 8px;
  }

  .list {
    list-style: none;
    padding: 0;
  }

  .item {
    padding: 1rem 0;
    border-bottom: 1px solid #ccc;
  }

  .item p {
    margin: 0.25rem 0;
  }

  .name {
    font-size: 1.15rem;
    margin: 0;
  }

  .tag {
    font-weight: normal;
    color: #555;
  }

  .contact {
    overflow-wrap: anywhere;
  }

  .status:empty {
    margin: 0;
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
