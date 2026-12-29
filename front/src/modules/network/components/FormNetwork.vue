<script setup lang="ts">
  import { computed, reactive, ref, watch } from 'vue'
  import { useRouter } from 'vue-router'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'
  import RichTextEditor from '@/modules/form/RichTextEditor.vue'
  import { useAuthStore } from '@/modules/auth/store'
  import { can } from '@/modules/auth/permissions'
  import { readPosition } from '@/modules/producer/position'
  import { useNetworkStore } from '../store'
  import type { CommuneDto, NetworkResponseDto } from '../types/NetworkResponseDto'
  import CommuneSearch from './CommuneSearch.vue'

  // Without `network`, the form creates one. The caller mounts it once the network is loaded.
  const props = defineProps<{ network?: NetworkResponseDto }>()

  const router = useRouter()
  const store = useNetworkStore()
  const auth = useAuthStore()

  const form = reactive({
    name: props.network?.name ?? '',
    shortDescription: props.network?.shortDescription ?? '',
    description: props.network?.description ?? '',
    visible: props.network?.visible ?? true,
    active: props.network?.active ?? true,
  })
  const commune = ref<CommuneDto | null>(props.network?.commune ?? null)
  // The position as people read it: two GPS numbers. Empty: the network is at the centre of its commune.
  const positionOf = (n?: NetworkResponseDto) =>
    !n || n.latitude === null || n.longitude === null ? '' : `${n.latitude}, ${n.longitude}`
  const savedPosition = positionOf(props.network)
  const position = ref(savedPosition)
  const moved = computed(
    () => !!commune.value && commune.value.code !== props.network?.commune?.code,
  )
  // The saved position is the one of the old commune: it goes, and the page says it (#431). The API
  // does not tell an exact position from the centre of the commune, so nothing is kept in silence.
  let emptied = false
  watch(moved, (isMoved) => {
    if (isMoved && savedPosition && position.value === savedPosition) {
      position.value = ''
      emptied = true
    } else if (!isMoved && emptied) {
      if (!position.value.trim()) position.value = savedPosition
      emptied = false
    }
  })
  const positionNote = computed(() =>
    moved.value && savedPosition && !position.value.trim()
      ? `Position vidée : le réseau sera au centre de ${commune.value!.name}. Pour garder l'ancienne position, écrivez ${savedPosition}.`
      : '',
  )
  const file = ref<File | null>(null)

  // A referent edits their network but does not move it: only admins choose the commune.
  const canMove = computed(() => can(auth.user, 'createNetwork'))
  // The same rule as the back: an admin of the network's own region, not of any region (#432).
  const canSwitchOff = computed(() =>
    props.network
      ? can(
          auth.user,
          'deleteNetwork',
          props.network.id,
          props.network.commune?.region.code ?? null,
        )
      : canMove.value,
  )
  // A regional admin is offered the communes of their regions only (the back refuses the others).
  const regionCodes = computed(() =>
    auth.user?.globalRole === 'REGIONAL_ADMIN' ? auth.user.regions.map((r) => r.code) : undefined,
  )

  async function save() {
    if (!props.network && !commune.value)
      throw new Error('Commune : champ obligatoire. Choisissez-la dans la liste.')
    // A position is sent when it changed, or when the commune did: alone, a new commune gives its centre.
    const changed = moved.value || position.value !== savedPosition
    const place = changed ? readPosition(position.value) : undefined
    if (changed && !place)
      throw new Error(
        'Position : un code Plus (8FW4V75V+8Q) ou deux nombres (43.6119, 3.8772) attendus.',
      )
    const data = new FormData()
    data.append('name', form.name)
    data.append('shortDescription', form.shortDescription)
    data.append('description', form.description)
    data.append('visible', String(form.visible))
    // Not shown, not sent: an old value would refuse the whole form after an admin changed it.
    if (canSwitchOff.value) data.append('active', String(form.active))
    if (moved.value) data.append('communeCode', commune.value!.code)
    if (place && 'plusCode' in place) data.append('plusCode', place.plusCode)
    else if (place && place.latitude !== null) {
      data.append('latitude', String(place.latitude))
      data.append('longitude', String(place.longitude))
    }
    // An empty field on a saved network: the centre of the commune, also when the network has no position yet (#384).
    else if (props.network && !position.value.trim()) data.append('resetPosition', 'true')
    if (file.value) data.append('file', file.value)

    if (props.network) await store.updateNetwork(props.network.id, data)
    else await store.addNetwork(data)
    await router.push('/network')
  }
</script>

<template>
  <div class="content">
    <BaseForm title="Réseau" submitLabel="Enregistrer" :action="save">
      <ElementForm title="Nom" v-model="form.name" :obligatory="true" />
      <div v-if="network" class="current-image">
        <p>Image actuelle :</p>
        <img :src="network.imageUrl" alt="Image actuelle du réseau" class="network-image" />
      </div>
      <ElementForm
        title="Image (JPEG, PNG ou WebP, 5 Mo au plus)"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        :obligatory="!network"
        @file-change="file = $event"
      />
      <CommuneSearch
        v-if="canMove"
        v-model="commune"
        :region-codes="regionCodes"
        :required="!network"
      />
      <p v-else class="commune">
        Commune :
        {{ commune ? `${commune.name} (${commune.code}), ${commune.region.name}` : 'aucune' }}. Seul
        un administrateur peut la changer.
      </p>
      <ElementForm
        title="Description courte (300 caractères au plus)"
        v-model="form.shortDescription"
      />
      <RichTextEditor v-model="form.description" title="Description" />
      <ElementForm
        v-model="position"
        title="Position (facultatif, code Plus 8FW4V75V+8Q ou GPS 43.6119, 3.8772 ; vide : centre de la commune)"
      />
      <p aria-live="polite" class="position-note">{{ positionNote }}</p>
      <div class="switches">
        <label>
          <input v-model="form.visible" type="checkbox" />
          Visible : le réseau est dans la liste publique et sur la carte
        </label>
        <label v-if="canSwitchOff">
          <input v-model="form.active" type="checkbox" />
          Actif : le réseau fonctionne en ce moment
        </label>
      </div>
    </BaseForm>
  </div>
</template>

<style scoped>
  .current-image {
    margin-bottom: 20px;
  }

  .position-note {
    font-weight: 600;
  }

  .position-note:empty {
    margin: 0;
  }

  .switches {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .switches input {
    width: 1.25rem;
    height: 1.25rem;
    vertical-align: middle;
  }

  .network-image {
    max-width: 200px;
    height: auto;
    border-radius: 8px;
    margin-top: 10px;
  }
</style>
