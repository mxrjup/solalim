<script setup lang="ts">
  import { computed, reactive, ref } from 'vue'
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
  const position = ref(positionOf(props.network))
  const file = ref<File | null>(null)

  // A referent edits their network but does not move it or switch it off: only admins choose the commune and `active`.
  const canMove = computed(() => can(auth.user, 'createNetwork'))
  // A regional admin is offered the communes of their regions only (the back refuses the others).
  const regionCodes = computed(() =>
    auth.user?.globalRole === 'REGIONAL_ADMIN' ? auth.user.regions.map((r) => r.code) : undefined,
  )

  async function save() {
    if (!props.network && !commune.value)
      throw new Error('Commune : champ obligatoire. Choisissez-la dans la liste.')
    // A typed position is sent only when it changed.
    const changed = position.value !== positionOf(props.network)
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
    data.append('active', String(form.active))
    // Sent only when it changes: the position then moves to the centre of the new commune.
    if (commune.value && commune.value.code !== props.network?.commune?.code)
      data.append('communeCode', commune.value.code)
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
      <div class="switches">
        <label>
          <input v-model="form.visible" type="checkbox" />
          Visible : le réseau est dans la liste publique et sur la carte
        </label>
        <label v-if="canMove">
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
