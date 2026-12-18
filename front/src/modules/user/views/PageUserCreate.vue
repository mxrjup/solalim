<script setup lang="ts">
  import { computed, nextTick, onMounted, reactive, ref } from 'vue'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage } from '@/config/axios'
  import { useAuthStore } from '@/modules/auth/store'
  import type { GlobalRole, RegionDto } from '@/modules/auth/types/AuthMeDto'
  import NetworkPicker from '../components/NetworkPicker.vue'
  import { ROLE_LABELS } from '../roles'
  import { userApi } from '../services/user.api'
  import type { CreatedUserDto, NetworkOptionDto } from '../types'

  const auth = useAuthStore()
  // A regional admin creates referents of their networks only: no role, no region (ADR 0005).
  const national = computed(() => auth.user?.globalRole === 'NATIONAL_ADMIN')

  const form = reactive({
    firstName: '',
    lastName: '',
    email: '',
    globalRole: 'NONE' as GlobalRole,
  })
  const regionIds = ref<number[]>([])
  const networks = ref<NetworkOptionDto[]>([])
  const regions = ref<RegionDto[]>([])
  const regionsError = ref('')
  const created = ref<CreatedUserDto | null>(null)
  const copied = ref('')
  const resultTitle = ref<HTMLElement>()

  onMounted(async () => {
    if (!national.value) return
    try {
      regions.value = await userApi.regions()
    } catch {
      regionsError.value = 'La liste des régions ne se charge pas. Rechargez la page.'
    }
  })

  async function save() {
    const regional = national.value && form.globalRole === 'REGIONAL_ADMIN'
    if (regional && !regionIds.value.length)
      throw new Error('Régions : choisissez au moins une région.')
    if (!national.value && !networks.value.length)
      throw new Error('Réseaux : choisissez au moins un réseau.')
    try {
      created.value = await userApi.create({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        globalRole: national.value ? form.globalRole : undefined,
        regionIds: regional ? regionIds.value : undefined,
        referentNetworkIds: networks.value.map((n) => n.id),
      })
    } catch (e) {
      throw new Error(
        apiErrorMessage(e, 'Impossible de créer le compte.', {
          EMAIL_TAKEN: 'Un compte utilise déjà cette adresse e-mail.',
        }),
      )
    }
    copied.value = ''
    // The form disappears: the focus goes to the result instead of being lost (RGAA 12.8).
    await nextTick()
    resultTitle.value?.focus()
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(created.value!.temporaryPassword)
      copied.value = 'Mot de passe copié.'
    } catch {
      copied.value = 'La copie a échoué : sélectionnez le mot de passe et copiez-le à la main.'
    }
  }
</script>

<template>
  <div class="content">
    <CustomButton variant="white" to="/comptes">Retour à la liste</CustomButton>
    <h1>Créer un compte</h1>

    <section v-if="created" class="result" aria-labelledby="result-title">
      <h2 id="result-title" ref="resultTitle" tabindex="-1">
        Compte créé pour {{ created.user.firstName }} {{ created.user.lastName }}
      </h2>
      <p>Mot de passe temporaire, valable 7 jours :</p>
      <p class="password">{{ created.temporaryPassword }}</p>
      <p>
        <strong>Ce mot de passe ne sera plus affiché.</strong> Donnez-le à la personne. À sa
        première connexion, elle choisit son propre mot de passe.
      </p>
      <CustomButton variant="green" @click="copy">Copier le mot de passe</CustomButton>
      <p role="status">{{ copied }}</p>
    </section>

    <BaseForm v-else title="Nouveau compte" submitLabel="Créer le compte" :action="save">
      <ElementForm title="Prénom" v-model="form.firstName" :obligatory="true" autocomplete="off" />
      <ElementForm title="Nom" v-model="form.lastName" :obligatory="true" autocomplete="off" />
      <ElementForm
        title="Adresse e-mail"
        type="email"
        v-model="form.email"
        :obligatory="true"
        autocomplete="off"
      />
      <div v-if="national" class="field">
        <label for="global-role">Rôle global</label>
        <select id="global-role" v-model="form.globalRole">
          <option v-for="(label, role) in ROLE_LABELS" :key="role" :value="role">
            {{ label }}
          </option>
        </select>
      </div>
      <p v-if="regionsError" role="alert" class="error">{{ regionsError }}</p>
      <fieldset v-if="national && form.globalRole === 'REGIONAL_ADMIN'">
        <legend>Régions de l'admin régional, au moins une</legend>
        <label v-for="region in regions" :key="region.id" class="region">
          <input v-model="regionIds" type="checkbox" :value="region.id" />
          {{ region.name }}
        </label>
      </fieldset>
      <NetworkPicker v-model="networks" :required="!national" />
    </BaseForm>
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

  .password {
    font-family: monospace;
    font-size: 1.5rem;
    letter-spacing: 0.1em;
    padding: 0.5rem;
    border: 2px solid #333;
    border-radius: 8px;
    user-select: all;
  }

  .error {
    color: #c00000;
    font-weight: 600;
  }
</style>
