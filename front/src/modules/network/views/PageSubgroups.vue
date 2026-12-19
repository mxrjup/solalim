<script setup lang="ts">
  import { computed, nextTick, onMounted, ref } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { storeToRefs } from 'pinia'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage } from '@/config/axios'
  import { useNetworkStore } from '../store'
  import { useAuthStore } from '@/modules/auth/store'
  import { can } from '@/modules/auth/permissions'
  import { subgroupApi } from '../services/subgroup.api'
  import type { SubgroupDto } from '../types/SubgroupDto'

  // Inventory A10: the current application creates sub-groups only in its database admin.
  const store = useNetworkStore()
  const { currentNetwork, isLoading, error } = storeToRefs(store)
  const id = Number(useRoute().params.id)
  const router = useRouter()
  const auth = useAuthStore()

  const subgroups = ref<SubgroupDto[]>([])
  // False until the list is read: an empty list after a failed load would be a false answer.
  const loaded = ref(false)
  const newName = ref('')
  const editedId = ref<number | null>(null)
  const editedName = ref('')
  const toDelete = ref<SubgroupDto | null>(null)
  const status = ref('')
  const failure = ref('')
  const isSaving = ref(false)
  const confirmDialog = ref<HTMLDialogElement>()
  let openedFrom: HTMLElement | null = null

  const ERRORS = {
    SUBGROUP_NAME_TAKEN: 'Ce réseau a déjà un sous-groupe de ce nom.',
    SUBGROUP_NOT_EMPTY:
      'Ce sous-groupe a encore des membres. Changez-les de sous-groupe, puis réessayez.',
    404: "Ce sous-groupe n'existe plus. Rechargez la page.",
  }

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

  async function load() {
    loaded.value = await run('', async () => {
      subgroups.value = await subgroupApi.list(id)
    })
  }

  /** `required` accepts spaces only: the back would refuse the trimmed name with a vague message. */
  function checkName(name: string): boolean {
    if (!name) failure.value = 'Nom du sous-groupe : champ obligatoire.'
    return !!name
  }

  /** Runs one API call: the message goes to the live region on success, to the alert on failure. */
  // Buttons stay enabled: a disabled button would lose the keyboard focus. A second click meanwhile is ignored.
  async function run(done: string, work: () => Promise<void>): Promise<boolean> {
    if (isSaving.value) return false
    failure.value = ''
    status.value = ''
    isSaving.value = true
    try {
      await work()
      status.value = done
      return true
    } catch (e) {
      failure.value = apiErrorMessage(e, "L'action a échoué. Réessayez.", ERRORS)
      return false
    } finally {
      isSaving.value = false
    }
  }

  const byName = (a: SubgroupDto, b: SubgroupDto) => a.name.localeCompare(b.name, 'fr')

  async function add() {
    const name = newName.value.trim()
    if (!checkName(name)) return
    await run(`Sous-groupe « ${name} » ajouté.`, async () => {
      subgroups.value = [...subgroups.value, await subgroupApi.create(id, name)].sort(byName)
      newName.value = ''
    })
  }

  async function startEdit(subgroup: SubgroupDto) {
    editedId.value = subgroup.id
    editedName.value = subgroup.name
    await nextTick()
    document.getElementById(`nom-${subgroup.id}`)?.focus()
  }

  async function stopEdit(subgroupId: number) {
    editedId.value = null
    await nextTick()
    document.getElementById(`renommer-${subgroupId}`)?.focus()
  }

  async function rename(subgroup: SubgroupDto) {
    const name = editedName.value.trim()
    if (!checkName(name)) return
    const ok = await run(`Sous-groupe renommé en « ${name} ».`, async () => {
      const updated = await subgroupApi.rename(subgroup.id, name)
      subgroups.value = subgroups.value.map((s) => (s.id === updated.id ? updated : s)).sort(byName)
    })
    if (ok) await stopEdit(subgroup.id)
  }

  // The clicked button, not document.activeElement: Safari and Firefox on macOS do not focus a clicked button.
  function askDelete(subgroup: SubgroupDto, event: MouseEvent) {
    openedFrom = event.currentTarget as HTMLElement
    toDelete.value = subgroup
    confirmDialog.value?.showModal()
  }

  async function remove() {
    const subgroup = toDelete.value
    confirmDialog.value?.close()
    if (!subgroup) return
    const ok = await run(`Sous-groupe « ${subgroup.name} » supprimé.`, async () => {
      await subgroupApi.remove(subgroup.id)
      subgroups.value = subgroups.value.filter((s) => s.id !== subgroup.id)
    })
    // The button that opened the dialog is gone: the focus goes to the add field.
    if (ok) document.getElementById('nouveau-nom')?.focus()
  }

  function returnFocus() {
    if (openedFrom?.isConnected) openedFrom.focus()
  }
</script>

<template>
  <div class="content">
    <CustomButton variant="white" :to="`/network/${id}`">Retour au réseau</CustomButton>
    <h1 class="title">Sous-groupes du réseau</h1>
    <div v-if="isLoading">Chargement...</div>
    <div v-else-if="error" class="error" role="alert">{{ error }}</div>
    <div v-else-if="allowed && currentNetwork" class="card">
      <p class="network">{{ currentNetwork.name }}</p>
      <p>Un sous-groupe est une partie du réseau, souvent un lieu de retrait. Il est facultatif.</p>

      <p class="status" role="status">{{ status }}</p>
      <p v-if="failure" class="error" role="alert">{{ failure }}</p>

      <CustomButton v-if="!loaded && !isSaving" variant="white" @click="load">
        Réessayer
      </CustomButton>
      <template v-if="loaded">
        <h2>Sous-groupes existants</h2>
        <p v-if="!subgroups.length">Ce réseau n'a pas de sous-groupe.</p>
        <ul v-else class="list">
          <li v-for="subgroup in subgroups" :key="subgroup.id" class="item">
            <form v-if="editedId === subgroup.id" class="row" @submit.prevent="rename(subgroup)">
              <label :for="`nom-${subgroup.id}`">Nouveau nom de « {{ subgroup.name }} »</label>
              <input
                :id="`nom-${subgroup.id}`"
                v-model="editedName"
                required
                maxlength="100"
                autocomplete="off"
              />
              <CustomButton variant="green" type="submit"> Enregistrer </CustomButton>
              <CustomButton variant="white" @click="stopEdit(subgroup.id)">Annuler</CustomButton>
            </form>
            <div v-else class="row">
              <span class="name">{{ subgroup.name }}</span>
              <CustomButton
                :id="`renommer-${subgroup.id}`"
                variant="white"
                :aria-label="`Renommer ${subgroup.name}`"
                @click="startEdit(subgroup)"
              >
                Renommer
              </CustomButton>
              <CustomButton
                variant="red"
                :aria-label="`Supprimer ${subgroup.name}`"
                @click="askDelete(subgroup, $event)"
              >
                Supprimer
              </CustomButton>
            </div>
          </li>
        </ul>

        <h2>Ajouter un sous-groupe</h2>
        <form class="row" @submit.prevent="add">
          <label for="nouveau-nom">Nom du sous-groupe <span aria-hidden="true">*</span></label>
          <input
            id="nouveau-nom"
            v-model="newName"
            required
            aria-required="true"
            aria-describedby="nouveau-nom-aide"
            maxlength="100"
            autocomplete="off"
          />
          <CustomButton variant="green" type="submit">Ajouter</CustomButton>
        </form>
        <p id="nouveau-nom-aide" class="hint">
          * : champ obligatoire. 100 caractères au plus. Deux sous-groupes d'un réseau ont des noms
          différents.
        </p>
      </template>

      <dialog
        ref="confirmDialog"
        class="confirm"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-text"
        @close="returnFocus"
      >
        <h2 id="confirm-title">Supprimer le sous-groupe « {{ toDelete?.name }} » ?</h2>
        <p id="confirm-text">
          Cette action est définitive. Un sous-groupe qui a encore des membres ne peut pas être
          supprimé.
        </p>
        <div class="actions">
          <CustomButton variant="white" @click="confirmDialog?.close()">Annuler</CustomButton>
          <CustomButton variant="red" @click="remove">Supprimer définitivement</CustomButton>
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
    padding: 0.5rem 0;
    border-bottom: 1px solid #ccc;
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
  }

  .row :deep(.custom-button),
  .confirm :deep(.custom-button) {
    padding-inline: 1.5rem;
  }

  .name {
    flex: 1 1 12rem;
    font-weight: 600;
  }

  input {
    flex: 1 1 12rem;
    padding: 0.5rem;
    font: inherit;
  }

  .hint {
    color: #555;
    font-size: 0.9rem;
  }

  .confirm {
    border: none;
    border-radius: 1rem;
    padding: 1.5rem;
    max-width: min(32rem, 100% - 2rem);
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

  .status:empty {
    margin: 0;
  }
</style>
