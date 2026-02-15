<script setup lang="ts">
  import { reactive, ref } from 'vue'
  import { useRouter } from 'vue-router'
  import { useNetworkStore } from '../store'
  import BaseForm from '@/modules/form/BaseForm.vue'
  import ElementForm from '@/modules/form/ElementForm.vue'

  const router = useRouter()
  const store = useNetworkStore()

  const form = reactive({
    name: '',
    location: '',
    description: '',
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
    console.log('name:', form.name)

    console.log(fd.get('name'), fd.get('location'), fd.get('description'), fd.get('file'))

    try {
      await store.addNetwork(fd)
      router.push('/network')
    } catch (e) {
      throw e
    }
  }
</script>
<template>
  <div class="content">
    <BaseForm title="Réseau" submitLabel="Enregistrer" :function="handleSubmit">
      <ElementForm title="Nom" v-model="form.name" name="name" type="text" :obligatory="true" />
      <ElementForm title="Image" type="file" @file-change="onFileSelected" :obligatory="true" />
      <ElementForm title="Location" v-model="form.location" name="location" type="text" />
      <ElementForm title="Description" v-model="form.description" name="description" type="text" />
    </BaseForm>
  </div>
</template>
