<script setup lang="ts">
  import { computed, nextTick, onMounted, reactive, ref } from 'vue'
  import { useRoute } from 'vue-router'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage, isNotFound } from '@/config/axios'
  import { useAuthStore } from '@/modules/auth/store'
  import { parityEnabled } from '@/config/features'
  import type { GlobalRole, RegionDto } from '@/modules/auth/types/AuthMeDto'
  import NetworkPicker from '../components/NetworkPicker.vue'
  import TemporaryPassword from '../components/TemporaryPassword.vue'
  import UserActions from '../components/UserActions.vue'
  import { ROLE_LABELS } from '../roles'
  import { userApi } from '../services/user.api'
  import type { CreatedUserDto, NetworkOptionDto, UserDto } from '../types'

  // One page for /comptes/nouveau (create) and /comptes/:id (edit).
  const route = useRoute()
  const id = route.params.id ? Number(route.params.id) : null

  const auth = useAuthStore()
  // A regional admin manages referents of their networks only: no role, no region (ADR 0005).
  const national = computed(() => auth.user?.globalRole === 'NATIONAL_ADMIN')
  const self = computed(() => id === auth.user?.id)

  const form = reactive({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    globalRole: 'NONE' as GlobalRole,
  })
  const regionIds = ref<number[]>([])
  const networks = ref<NetworkOptionDto[]>([])
  const regions = ref<RegionDto[]>([])
  const regionsError = ref('')
  const loadError = ref('')
  const user = ref<UserDto | null>(null)
  const saved = ref('')
  const created = ref<CreatedUserDto | null>(null)
  const resultTitle = ref<HTMLElement>()

  /** The account the fields were filled with. `user` can be newer: an account action reads it again. */
  let filled: UserDto | null = null

  function fill(u: UserDto) {
    user.value = u
    filled = u
    Object.assign(form, {
      firstName: u.firstName,
      lastName: u.lastName,
      email: u.email,
      phone: u.phone ?? '',
      globalRole: u.globalRole,
    })
    regionIds.value = u.regions.map((r) => r.id)
    // The form preloads the referent networks (ADR 0005, PUT /user/:id).
    networks.value = referentNetworks(u).map((m) => ({
      id: m.networkId,
      name: m.networkName,
      commune: null,
    }))
  }

  const referentNetworks = (u: UserDto) => u.memberships.filter((m) => m.roles.includes('REFERENT'))

  const sameIds = (a: number[], b: number[]) =>
    a.length === b.length && a.every((id) => b.includes(id))

  onMounted(async () => {
    if (id !== null)
      try {
        fill(await userApi.get(id))
      } catch (e) {
        loadError.value = isNotFound(e)
          ? 'Ce compte n’existe pas ou n’est pas dans votre périmètre.'
          : 'Le compte ne se charge pas. Rechargez la page.'
      }
    if (!national.value) return
    try {
      regions.value = await userApi.regions()
    } catch {
      regionsError.value = 'La liste des régions ne se charge pas. Rechargez la page.'
    }
  })

  async function save() {
    saved.value = ''
    const regional = national.value && form.globalRole === 'REGIONAL_ADMIN'
    if (regional && !regionIds.value.length)
      throw new Error('Régions : choisissez au moins une région.')
    if (!national.value && !networks.value.length)
      throw new Error('Réseaux : choisissez au moins un réseau.')
    const names = {
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim(),
    }
    const roleChanged = national.value && !self.value && form.globalRole !== filled?.globalRole
    const role = {
      // Never one's own (SELF_ACTION).
      globalRole: roleChanged ? form.globalRole : undefined,
      regionIds:
        regional &&
        !self.value &&
        (roleChanged || !sameIds(regionIds.value, filled?.regions.map((r) => r.id) ?? []))
          ? regionIds.value
          : undefined,
    }
    const referentNetworkIds = networks.value.map((n) => n.id)
    try {
      if (id === null)
        created.value = await userApi.create({ ...names, ...role, referentNetworkIds })
      else {
        const old = filled! // The form shows only once filled.
        // Only what changed: an old value would undo a change made meanwhile (#442, #454).
        const changed = <T,>(value: T, before: T) => (value === before ? undefined : value)
        // The phone is changed here only (the creation does not take it). Empty = remove it (A4).
        const phone = form.phone.trim()
        fill(
          await userApi.update(id, {
            firstName: changed(names.firstName, old.firstName),
            lastName: changed(names.lastName, old.lastName),
            email: changed(names.email, old.email),
            ...role,
            referentNetworkIds: sameIds(
              referentNetworkIds,
              referentNetworks(old).map((m) => m.networkId),
            )
              ? undefined
              : referentNetworkIds,
            ...(parityEnabled && phone !== (old.phone ?? '') && { phone: phone || null }),
          }),
        )
        saved.value = 'Modifications enregistrées.'
        return
      }
    } catch (e) {
      throw new Error(
        apiErrorMessage(e, 'Impossible d’enregistrer le compte.', {
          // "Adresse e-mail : …" links the message to the field (BaseForm, #268).
          EMAIL_TAKEN: 'Adresse e-mail : un compte utilise déjà cette adresse.',
          LAST_NATIONAL_ADMIN: 'C’est le dernier admin national : son rôle ne peut pas changer.',
          CONCURRENT_CHANGE: 'Le compte a changé entre-temps. Rechargez la page, puis réessayez.',
        }),
      )
    }
    // The form disappears: the focus goes to the result instead of being lost (RGAA 12.8).
    await nextTick()
    resultTitle.value?.focus()
  }
</script>

<template>
  <div class="content">
    <CustomButton variant="white" to="/comptes">Retour à la liste</CustomButton>
    <h1>{{ id === null ? 'Créer un compte' : 'Modifier un compte' }}</h1>

    <p v-if="loadError" role="alert" class="error">{{ loadError }}</p>

    <section v-else-if="created" class="result" aria-labelledby="result-title">
      <h2 id="result-title" ref="resultTitle" tabindex="-1">
        Compte créé pour {{ created.user.firstName }} {{ created.user.lastName }}
      </h2>
      <TemporaryPassword
        :password="created.temporaryPassword"
        :expiresAt="created.user.temporaryPasswordExpiresAt"
      />
    </section>

    <template v-else-if="id === null || user">
      <BaseForm
        :title="id === null ? 'Nouveau compte' : `${user!.firstName} ${user!.lastName}`"
        :submitLabel="id === null ? 'Créer le compte' : 'Enregistrer'"
        :action="save"
      >
        <ElementForm
          title="Prénom"
          v-model="form.firstName"
          :obligatory="true"
          autocomplete="off"
        />
        <ElementForm title="Nom" v-model="form.lastName" :obligatory="true" autocomplete="off" />
        <ElementForm
          title="Adresse e-mail"
          type="email"
          v-model="form.email"
          :obligatory="true"
          autocomplete="off"
        />
        <ElementForm
          v-if="parityEnabled && id !== null"
          title="Téléphone (par exemple 06 12 34 56 78)"
          v-model="form.phone"
          autocomplete="off"
        />
        <div v-if="national && !self" class="field">
          <label for="global-role">Rôle global</label>
          <select id="global-role" v-model="form.globalRole">
            <option v-for="(label, role) in ROLE_LABELS" :key="role" :value="role">
              {{ label }}
            </option>
          </select>
        </div>
        <p v-if="regionsError" role="alert" class="error">{{ regionsError }}</p>
        <fieldset v-if="national && !self && form.globalRole === 'REGIONAL_ADMIN'">
          <legend>Régions de l'admin régional, au moins une</legend>
          <label v-for="region in regions" :key="region.id" class="region">
            <input v-model="regionIds" type="checkbox" :value="region.id" />
            {{ region.name }}
          </label>
        </fieldset>
        <NetworkPicker v-model="networks" :required="!national" />
      </BaseForm>
      <p role="status" class="saved">{{ saved }}</p>
      <!-- Only the account state changes: the fields being typed stay as they are. -->
      <UserActions v-if="user && !self" :user="user" @changed="(u) => (user = u)" />
    </template>
  </div>
</template>

<style scoped>
  .content {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1rem;
    padding: 0 1rem;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }

  .field label,
  legend {
    font-weight: bold;
    padding-left: 0.3rem;
  }

  select {
    padding: 0.5rem;
    font-size: 1rem;
    border-radius: 8px;
  }

  fieldset {
    border: 1px solid #767676;
    border-radius: 8px;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
    gap: 0.3rem;
  }

  .region input {
    width: 1.1rem;
    height: 1.1rem;
    vertical-align: middle;
  }

  .result {
    max-width: 40rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
