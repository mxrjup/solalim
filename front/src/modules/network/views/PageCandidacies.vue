<script setup lang="ts">
  import { onMounted, ref } from 'vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage, isNotFound } from '@/config/axios'
  import { useAuthStore } from '@/modules/auth/store'
  import { candidacyAnswerApi } from '../services/candidacyAnswer.api'
  import { PENDING_LIMIT, type PendingCandidacyDto } from '../types/PendingCandidacyDto'

  // Inventory G2: the pending candidacies of all my networks, on one page.
  const auth = useAuthStore()
  const candidacies = ref<PendingCandidacyDto[]>([])
  // False until the list is read: an empty list after a failed load would be a false answer.
  const loaded = ref(false)
  const isLoading = ref(false)
  /** The back may have more candidacies than the ones it sent. */
  const truncated = ref(false)
  const status = ref('')
  const failure = ref('')
  const isSaving = ref(false)
  const title = ref<HTMLElement>()

  onMounted(load)

  const fullName = (c: PendingCandidacyDto) => `${c.firstName} ${c.lastName}`
  const since = (c: PendingCandidacyDto) =>
    new Date(c.since).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' })

  async function load() {
    if (isLoading.value) return
    isLoading.value = true
    failure.value = ''
    try {
      candidacies.value = await candidacyAnswerApi.pending()
      truncated.value = candidacies.value.length >= PENDING_LIMIT
      loaded.value = true
    } catch (e) {
      failure.value = apiErrorMessage(e, 'Impossible de charger les candidatures. Réessayez.')
    } finally {
      isLoading.value = false
    }
  }

  /** The button goes during the load: the focus must not be lost. */
  function retry() {
    title.value?.focus()
    return load()
  }

  // Buttons stay enabled: a disabled button would lose the keyboard focus. A second click meanwhile is ignored.
  async function answer(c: PendingCandidacyDto, accept: boolean) {
    if (isSaving.value) return
    isSaving.value = true
    status.value = ''
    failure.value = ''
    let gone = true
    try {
      await candidacyAnswerApi.answer(c.networkId, c.userId, accept)
      status.value = accept
        ? `${fullName(c)} est maintenant acheteur du réseau « ${c.networkName} ».`
        : `Candidature de ${fullName(c)} au réseau « ${c.networkName} » refusée.`
    } catch (e) {
      // 404: cancelled, or another manager answered first. The line is out of date.
      gone = isNotFound(e)
      failure.value = apiErrorMessage(e, "La réponse n'est pas enregistrée. Réessayez.", {
        404: `La candidature de ${fullName(c)} n'est plus en attente.`,
        CONCURRENT_CHANGE: 'Cette candidature a changé entre-temps. Réessayez.',
      })
    } finally {
      isSaving.value = false
    }
    if (gone) {
      candidacies.value = candidacies.value.filter((x) => x !== c)
      // The clicked button goes with its line: the focus must not be lost.
      title.value?.focus()
      // The first 200 are done: read the next ones, never say « Aucune candidature » too early.
      if (truncated.value && !candidacies.value.length) await load()
    }
  }
</script>

<template>
  <div class="content">
    <CustomButton variant="white" to="/network">Retour à la liste des réseaux</CustomButton>
    <h1 ref="title" class="title" tabindex="-1">Candidatures en attente</h1>
    <div class="card">
      <p>
        Ces personnes veulent rejoindre un réseau que vous gérez. Une personne acceptée devient
        acheteur du réseau.
      </p>
      <p class="status" role="status">{{ isLoading ? 'Chargement...' : status }}</p>
      <p v-if="failure" class="error" role="alert">{{ failure }}</p>

      <CustomButton v-if="!loaded && !isLoading" variant="white" @click="retry"
        >Réessayer</CustomButton
      >
      <template v-else-if="loaded">
        <p v-if="!candidacies.length && !truncated">Aucune candidature en attente.</p>
        <p v-else-if="truncated">
          Seules les {{ PENDING_LIMIT }} candidatures les plus anciennes sont affichées. Les
          suivantes s'affichent quand vous avez répondu à celles-ci.
        </p>
        <ul class="list">
          <li v-for="c in candidacies" :key="`${c.networkId}-${c.userId}`" class="item">
            <h2 class="name">{{ fullName(c) }}, {{ c.networkName }}</h2>
            <p class="contact">
              <a :href="`mailto:${c.email}`">{{ c.email }}</a>
              <span v-if="c.phone"> · {{ c.phone }}</span>
            </p>
            <p>Candidature du {{ since(c) }}</p>
            <p v-if="c.userId === auth.user?.id">
              C'est votre candidature : un autre responsable doit y répondre.
            </p>
            <div v-else class="actions">
              <CustomButton
                variant="green"
                :aria-label="`Accepter ${fullName(c)}, ${c.networkName}`"
                @click="answer(c, true)"
              >
                Accepter
              </CustomButton>
              <CustomButton
                variant="red"
                :aria-label="`Refuser ${fullName(c)}, ${c.networkName}`"
                @click="answer(c, false)"
              >
                Refuser
              </CustomButton>
            </div>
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

  .list {
    list-style: none;
    padding: 0;
  }

  .item {
    padding: 1rem 0;
    border-bottom: 1px solid #ccc;
  }

  .name {
    font-size: 1.15rem;
    margin: 0;
  }

  .contact {
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
  }

  .actions :deep(.custom-button) {
    padding-inline: 1.5rem;
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }

  .status:empty {
    margin: 0;
  }
</style>
