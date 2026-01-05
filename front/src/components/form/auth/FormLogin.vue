<script setup lang="ts">
  import { ref } from 'vue'
  import BaseForm from '../BaseForm.vue'
  import ElementForm from '../ElementForm.vue'

  const formData = ref({
    email: '',
    password: '',
  })

  async function onSubmit() {
    console.log('Form submitted with:', formData.value)
  }
</script>
<template>
  <BaseForm
    title="Connexion"
    submitLabel="Se connecter"
    note="Tout les champs sont obligatoires"
    :function="onSubmit"
  >
    <ElementForm title="Email" v-model="formData.email" type="email" :obligatory="true" />
    <ElementForm
      title="Mot de passe"
      v-model="formData.password"
      type="password"
      :obligatory="true"
    />
  </BaseForm>
</template>
