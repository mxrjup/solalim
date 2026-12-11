<script setup lang="ts">
  import { reactive, ref } from 'vue'
  import { useRouter } from 'vue-router'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'
  import { useNetworkStore } from '../store'
  import type { NetworkResponseDto } from '../types/NetworkResponseDto'

  // Without `network`, the form creates one. The caller mounts it once the network is loaded.
  const props = defineProps<{ network?: NetworkResponseDto }>()

  const router = useRouter()
  const store = useNetworkStore()

  const form = reactive({
    name: props.network?.name ?? '',
    location: props.network?.location ?? '',
    description: props.network?.description ?? '',
  })
  const file = ref<File | null>(null)

  async function save() {
    const data = new FormData()
    data.append('name', form.name)
    data.append('location', form.location)
    data.append('description', form.description)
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
      <ElementForm title="Lieu" v-model="form.location" />
      <ElementForm title="Description" v-model="form.description" />
    </BaseForm>
  </div>
</template>

<style scoped>
  .current-image {
    margin-bottom: 20px;
  }

  .network-image {
    max-width: 200px;
    height: auto;
    border-radius: 8px;
    margin-top: 10px;
  }
</style>
