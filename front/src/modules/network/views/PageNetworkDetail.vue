<script setup lang="ts">
  import { computed, onMounted, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { storeToRefs } from 'pinia'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import RichText from '@/modules/basic/RichText.vue'
  import NetworkMembership from '../components/NetworkMembership.vue'
  import { useNetworkStore } from '../store'
  import { useAuthStore } from '@/modules/auth/store'
  import { can } from '@/modules/auth/permissions'
  import { parityEnabled } from '@/config/features'
  import { setPageTitle } from '@/router/pageTitle'
  import { placeOf, statesOf } from '../place'

  const store = useNetworkStore()
  const router = useRouter()
  const auth = useAuthStore()
  const { currentNetwork, isLoading, error } = storeToRefs(store)
  const id = Number(useRoute().params.id)
  // The page has an h2 « Description » already: the titles of the text come one level below it (RGAA 9.1).
  const description = computed(() =>
    currentNetwork.value?.description?.replace(/<(\/?)h2>/g, '<$1h3>'),
  )
  // Directory (P23): managers, and members with a role other than candidate. The back checks it again.
  const seesDirectory = computed(
    () =>
      can(auth.user, 'editNetwork', id, currentNetwork.value?.commune?.region.code ?? null) ||
      !!auth.user?.memberships.some(
        (m) => m.networkId === id && m.roles.some((r) => r !== 'CANDIDATE'),
      ),
  )
  const deleteError = ref('')
  const isDeleting = ref(false)
  // Native modal dialog: the browser makes the rest of the page inert (focus stays inside) and Escape closes it.
  const confirmDialog = ref<HTMLDialogElement>()
  let openedFrom: HTMLElement | null = null

  // The clicked button, not document.activeElement: Safari and Firefox on macOS do not focus a clicked button.
  function askDelete(event: MouseEvent) {
    openedFrom = event.currentTarget as HTMLElement
    confirmDialog.value?.showModal()
  }

  function returnFocus() {
    openedFrom?.focus()
  }

  // A watcher stops with the page: a late answer never renames the next page.
  watch(currentNetwork, (network) => {
    if (network?.id === id) setPageTitle(network.name)
  })
  onMounted(() => store.fetchNetwork(id))

  async function deleteNetwork() {
    confirmDialog.value?.close()
    deleteError.value = ''
    isDeleting.value = true
    try {
      await store.deleteNetwork(id)
      await router.push('/network')
    } catch (e) {
      deleteError.value = e instanceof Error ? e.message : String(e)
    } finally {
      isDeleting.value = false
    }
  }
</script>

<template>
  <div class="content">
    <CustomButton variant="white" to="/network">Retour à la liste</CustomButton>
    <div v-if="isLoading">Chargement...</div>
    <div v-else-if="error" class="error" role="alert">{{ error }}</div>
    <div v-else-if="currentNetwork?.id === id" class="card">
      <img :src="currentNetwork.imageUrl" alt="" class="logo" />
      <h1 class="title">{{ currentNetwork.name }}</h1>
      <p class="location">{{ placeOf(currentNetwork) }}</p>
      <p v-if="statesOf(currentNetwork).length" class="states">
        {{ statesOf(currentNetwork).join(', ') }}
      </p>
      <p v-if="currentNetwork.shortDescription" class="short">
        {{ currentNetwork.shortDescription }}
      </p>

      <section v-if="description" class="section">
        <h2>Description</h2>
        <RichText class="description" :html="description" />
      </section>

      <section class="date">
        <h2>Date de création</h2>
        <p>{{ new Date(currentNetwork.createdAt).toLocaleDateString('fr-FR') }}</p>
      </section>

      <NetworkMembership v-if="parityEnabled" :network-id="id" />

      <div class="button">
        <CustomButton
          v-if="can(auth.user, 'editNetwork', id, currentNetwork.commune?.region.code ?? null)"
          variant="white"
          :to="`/network/${currentNetwork.id}/edit`"
        >
          Modifier
        </CustomButton>
        <CustomButton
          v-if="
            parityEnabled &&
            can(auth.user, 'editNetwork', id, currentNetwork.commune?.region.code ?? null)
          "
          variant="white"
          :to="`/network/${currentNetwork.id}/sous-groupes`"
        >
          Sous-groupes
        </CustomButton>
        <CustomButton
          v-if="
            parityEnabled &&
            can(auth.user, 'editNetwork', id, currentNetwork.commune?.region.code ?? null)
          "
          variant="white"
          :to="`/network/${currentNetwork.id}/membres`"
        >
          Membres
        </CustomButton>
        <CustomButton
          v-if="parityEnabled && seesDirectory"
          variant="white"
          :to="`/network/${currentNetwork.id}/annuaire`"
        >
          Annuaire
        </CustomButton>
        <CustomButton
          v-if="parityEnabled && seesDirectory"
          variant="white"
          :to="`/network/${currentNetwork.id}/messages`"
        >
          Messages
        </CustomButton>
        <CustomButton
          v-if="can(auth.user, 'deleteNetwork', id, currentNetwork.commune?.region.code ?? null)"
          variant="red"
          :disabled="isDeleting"
          @click="askDelete"
        >
          Supprimer
        </CustomButton>
      </div>
      <p v-if="deleteError" class="error" role="alert">{{ deleteError }}</p>
      <dialog
        ref="confirmDialog"
        class="confirm"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-text"
        @close="returnFocus"
      >
        <h2 id="confirm-title">Supprimer le réseau « {{ currentNetwork.name }} » ?</h2>
        <p id="confirm-text">Cette action est définitive.</p>
        <div class="actions">
          <CustomButton variant="white" @click="confirmDialog?.close()">Annuler</CustomButton>
          <CustomButton variant="red" @click="deleteNetwork">Supprimer définitivement</CustomButton>
        </div>
      </dialog>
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
    width: 80%;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .logo {
    width: 80%;
    height: 80%;
    object-fit: contain;
    margin-bottom: 1rem;
  }

  .title {
    margin: 0.25rem 0;
    text-align: center;
  }

  .location {
    margin: 0.25rem 0 1rem 0;
    color: #666;
    font-style: italic;
  }

  .states {
    margin: 0 0 1rem 0;
    padding: 0.1rem 0.6rem;
    border: 2px solid #333;
    border-radius: 1rem;
    font-weight: bold;
  }

  .short {
    font-weight: 600;
    text-align: center;
  }

  .section {
    width: 100%;
    margin-top: 1rem;
    text-align: left;
  }

  .description {
    margin-top: 0.5rem;
    color: #222;
  }

  .confirm {
    border: none;
    border-radius: 1rem;
    padding: 1.5rem;
    max-width: min(32rem, 100% - 2rem);
  }

  .confirm :deep(.custom-button) {
    padding-inline: 1.5rem;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
  }

  .confirm::backdrop {
    background: rgba(0, 0, 0, 0.5);
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
