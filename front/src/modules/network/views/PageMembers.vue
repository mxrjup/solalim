<script setup lang="ts">
  import { computed, onMounted, reactive, ref } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { storeToRefs } from 'pinia'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage } from '@/config/axios'
  import { useNetworkStore } from '../store'
  import { useAuthStore } from '@/modules/auth/store'
  import { can } from '@/modules/auth/permissions'
  import type { MembershipRole } from '@/modules/auth/types/AuthMeDto'
  import { candidacyAnswerApi } from '../services/candidacyAnswer.api'
  import { memberApi } from '../services/member.api'
  import { subgroupApi } from '../services/subgroup.api'
  import type { MemberDto, MemberRequestDto } from '../types/MemberDto'
  import type { SubgroupDto } from '../types/SubgroupDto'

  // Inventory G13: for each member, tick the roles and choose the sub-group.
  const ROLES: { role: MembershipRole; field: `is${string}`; label: string }[] = [
    { role: 'BUYER', field: 'isBuyer', label: 'Acheteur' },
    { role: 'CANDIDATE', field: 'isCandidate', label: 'Candidat' },
    { role: 'PRODUCER', field: 'isProducer', label: 'Producteur' },
    { role: 'REFERENT', field: 'isReferent', label: 'Référent du réseau' },
    { role: 'REGULATOR', field: 'isRegulator', label: 'Régulateur du sous-groupe' },
  ]

  const ERRORS = {
    SELF_ACTION: 'Vous ne pouvez pas changer vous-même votre rôle acheteur ou candidat.',
    CONCURRENT_CHANGE: 'Ce membre a changé entre-temps. Rechargez la page, puis réessayez.',
    FORBIDDEN: 'Seul un admin national peut changer ce compte.',
    400: 'Sous-groupe : un régulateur doit avoir un sous-groupe de ce réseau.',
    404: "Ce membre ou ce sous-groupe n'existe plus. Rechargez la page.",
  }

  const store = useNetworkStore()
  const { currentNetwork, isLoading, error } = storeToRefs(store)
  const id = Number(useRoute().params.id)
  const router = useRouter()
  const auth = useAuthStore()

  type Draft = { roles: Record<MembershipRole, boolean>; subgroupId: number | null }
  const members = ref<MemberDto[]>([])
  const subgroups = ref<SubgroupDto[]>([])
  const drafts = reactive<Record<number, Draft>>({})
  // False until the lists are read: an empty list after a failed load would be a false answer.
  const loaded = ref(false)
  const status = ref('')
  const failure = ref('')
  const isSaving = ref(false)

  // The router knows only the id: once the region is known, a regional admin out of it gets the 403 page.
  const allowed = computed(
    () =>
      currentNetwork.value?.id === id &&
      can(auth.user, 'editNetwork', id, currentNetwork.value.commune?.region.code ?? null),
  )

  onMounted(async () => {
    await store.fetchNetwork(id)
    if (currentNetwork.value?.id !== id) return
    if (!allowed.value) return router.replace('/interdit')
    await load()
  })

  const fullName = (m: MemberDto) => `${m.firstName} ${m.lastName}`

  function setDraft(m: MemberDto) {
    drafts[m.userId] = {
      roles: Object.fromEntries(ROLES.map(({ role }) => [role, m.roles.includes(role)])) as Record<
        MembershipRole,
        boolean
      >,
      subgroupId: m.subgroupId,
    }
  }

  async function load() {
    failure.value = ''
    try {
      const [list, groups] = await Promise.all([memberApi.list(id), subgroupApi.list(id)])
      members.value = list.sort((a, b) =>
        `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'fr'),
      )
      subgroups.value = groups
      list.forEach(setDraft)
      loaded.value = true
    } catch (e) {
      failure.value = apiErrorMessage(e, 'Impossible de charger les membres. Réessayez.')
    }
  }

  // Inventory G3.
  async function toggleValidation() {
    const network = currentNetwork.value
    if (isSaving.value || !network) return
    status.value = ''
    failure.value = ''
    isSaving.value = true
    try {
      await candidacyAnswerApi.setValidation(id, !network.autoValidate)
      network.autoValidate = !network.autoValidate
      status.value = `Validation automatique ${network.autoValidate ? 'activée' : 'désactivée'}.`
    } catch (e) {
      failure.value = apiErrorMessage(e, "Le réglage n'est pas enregistré. Réessayez.")
    } finally {
      isSaving.value = false
    }
  }

  // Buttons stay enabled: a disabled button would lose the keyboard focus. A second click meanwhile is ignored.
  async function save(m: MemberDto) {
    if (isSaving.value) return
    const draft = drafts[m.userId]!
    status.value = ''
    failure.value = ''
    if (draft.roles.REGULATOR && draft.subgroupId === null) {
      failure.value = `Sous-groupe de ${fullName(m)} : un régulateur doit avoir un sous-groupe.`
      document.getElementById(`sous-groupe-${m.userId}`)?.focus()
      return
    }
    // Only the changed fields: a field changed meanwhile by another manager keeps its new value.
    const body: MemberRequestDto = Object.fromEntries(
      ROLES.filter(({ role }) => draft.roles[role] !== m.roles.includes(role)).map(
        ({ role, field }) => [field, draft.roles[role]],
      ),
    )
    if (draft.subgroupId !== m.subgroupId) body.subgroupId = draft.subgroupId
    if (!Object.keys(body).length) {
      status.value = `Aucun changement pour ${fullName(m)}.`
      return
    }
    isSaving.value = true
    try {
      const updated = await memberApi.update(id, m.userId, body)
      if (updated.roles.length) {
        members.value = members.value.map((x) => (x.userId === updated.userId ? updated : x))
        setDraft(updated)
        status.value = `Rôles de ${fullName(m)} enregistrés.`
      } else {
        // Out of the network: the line goes, and the focus goes to the title, not lost on the body.
        members.value = members.value.filter((x) => x.userId !== updated.userId)
        delete drafts[updated.userId]
        status.value = `${fullName(m)} n'est plus membre du réseau.`
        document.getElementById('titre-membres')?.focus()
      }
    } catch (e) {
      failure.value = apiErrorMessage(e, "L'enregistrement a échoué. Réessayez.", ERRORS)
    } finally {
      isSaving.value = false
    }
  }
</script>

<template>
  <div class="content">
    <CustomButton variant="white" :to="`/network/${id}`">Retour au réseau</CustomButton>
    <h1 id="titre-membres" class="title" tabindex="-1">Membres du réseau</h1>
    <div v-if="isLoading" role="status">Chargement...</div>
    <div v-else-if="error" class="error" role="alert">{{ error }}</div>
    <div v-else-if="allowed && currentNetwork" class="card">
      <p class="network">{{ currentNetwork.name }}</p>
      <section aria-labelledby="titre-candidatures">
        <h2 id="titre-candidatures" class="name">Candidatures</h2>
        <p>
          Validation automatique :
          <strong>{{ currentNetwork.autoValidate ? 'activée' : 'désactivée' }}</strong>. Quand elle
          est activée, une personne déjà acheteur dans un autre réseau rejoint celui-ci sans
          attendre votre réponse.
        </p>
        <div class="row">
          <CustomButton variant="white" @click="toggleValidation">
            {{ currentNetwork.autoValidate ? 'Désactiver' : 'Activer' }} la validation automatique
          </CustomButton>
          <CustomButton variant="white" to="/candidatures">Candidatures en attente</CustomButton>
        </div>
      </section>
      <p>
        Cochez les rôles de chaque membre, choisissez son sous-groupe, puis cliquez sur «
        Enregistrer ». Un membre sans aucun rôle quitte le réseau.
      </p>

      <p class="status" role="status">{{ status }}</p>
      <p v-if="failure" class="error" role="alert">{{ failure }}</p>

      <CustomButton v-if="!loaded" variant="white" @click="load">Réessayer</CustomButton>
      <template v-else>
        <p v-if="!members.length">Ce réseau n'a pas encore de membre.</p>
        <ul v-else class="list">
          <li v-for="m in members" :key="m.userId" class="item">
            <h2 :id="`membre-${m.userId}`" class="name">
              {{ fullName(m) }}
              <span v-if="!m.active" class="tag">(compte arrêté)</span>
            </h2>
            <p class="contact">
              <a :href="`mailto:${m.email}`">{{ m.email }}</a>
              <span v-if="m.phone"> · {{ m.phone }}</span>
            </p>
            <form class="member-form" @submit.prevent="save(m)">
              <fieldset>
                <legend>Rôles de {{ fullName(m) }}</legend>
                <div v-for="r in ROLES" :key="r.role" class="check">
                  <input
                    :id="`role-${m.userId}-${r.role}`"
                    v-model="drafts[m.userId]!.roles[r.role]"
                    type="checkbox"
                  />
                  <label :for="`role-${m.userId}-${r.role}`">{{ r.label }}</label>
                </div>
              </fieldset>
              <div class="row">
                <label :for="`sous-groupe-${m.userId}`">Sous-groupe de {{ fullName(m) }}</label>
                <select :id="`sous-groupe-${m.userId}`" v-model="drafts[m.userId]!.subgroupId">
                  <option :value="null">Aucun sous-groupe</option>
                  <option v-for="s in subgroups" :key="s.id" :value="s.id">{{ s.name }}</option>
                </select>
              </div>
              <CustomButton
                variant="green"
                type="submit"
                :aria-label="`Enregistrer les rôles de ${fullName(m)}`"
              >
                Enregistrer
              </CustomButton>
            </form>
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

  .tag {
    font-weight: normal;
    color: #555;
  }

  .contact {
    margin: 0.25rem 0 0.75rem;
    overflow-wrap: anywhere;
  }

  .member-form {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.75rem;
  }

  fieldset {
    border: 1px solid #999;
    border-radius: 0.5rem;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.25rem;
  }

  .check {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }

  .row {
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

  .row :deep(.custom-button),
  .member-form :deep(.custom-button) {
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
