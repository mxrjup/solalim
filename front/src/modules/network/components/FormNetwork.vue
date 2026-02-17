<script setup lang="ts">
  import { reactive, ref } from 'vue'
  import { useRouter } from 'vue-router'
  import { useNetworkStore } from '../store'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'

  const router = useRouter()
  const store = useNetworkStore()

  const props = defineProps<{
    name?: string
    location?: string
    description?: string
    imageUrl?: string
    id?: number
    type: 'create' | 'update'
  }>()

  const form = reactive({
    name: props.name || '',
    location: props.location || '',
    description: props.description || '',
    imageUrl: props.imageUrl || '',
  })

  const file = ref<File | null>(null)

  function onFileSelected(selectedFile: File) {
    file.value = selectedFile
  }

  async function handleSubmit() {
    const fd = new FormData()
    fd.append('name', form.name)
    fd.append('location', form.location || '')
    fd.append('description', form.description || '')

    if (file.value) {
      fd.append('file', file.value)
    }

    try {
      if (props.type === 'update') {
        console.log('Updating network with data:', fd)
        await store.updateNetwork(props.id!, fd)
        router.push('/network')
      } else {
        console.log('Adding network with data:', fd)
        await store.addNetwork(fd)
        router.push('/network')
      }
    } catch (e) {
      throw e
    }
  }
</script>
<template>
  <div class="content">
    <BaseForm title="Réseau" submitLabel="Enregistrer" :function="handleSubmit">
      <ElementForm title="Nom" v-model="form.name" name="name" type="text" :obligatory="true" />
      <div v-if="props.type === 'update'" class="current-image">
        <p>Image actuelle :</p>
        <img :src="props.imageUrl" alt="Current Network" class="network-image" />
        <ElementForm title="Image" type="file" @file-change="onFileSelected" />
      </div>
      <div v-else>
        <ElementForm title="Image" type="file" @file-change="onFileSelected" :obligatory="true" />
      </div>
      <ElementForm title="Location" v-model="form.location" name="location" type="text" />
      <ElementForm title="Description" v-model="form.description" name="description" type="text" />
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
