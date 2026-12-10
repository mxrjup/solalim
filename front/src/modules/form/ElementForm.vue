<script setup lang="ts">
  import { ref, onMounted } from 'vue'

  const props = withDefaults(
    defineProps<{
      title: string
      modelValue?: string | number | boolean
      type?: 'text' | 'number' | 'checkbox' | 'password' | 'email' | 'tel' | 'file'
      obligatory?: boolean
      id?: string
    }>(),
    {
      modelValue: '',
      type: 'text',
      obligatory: false,
    },
  )

  // Génère un ID unique pour l'input et la gestion de l'accessibilité
  const inputId = ref(props.id || '')

  onMounted(() => {
    // On génère l'ID aléatoire uniquement côté client
    if (!inputId.value) {
      inputId.value = `input-${Math.random().toString(36).substr(2, 9)}`
    }
  })

  const emit = defineEmits<{
    (e: 'update:modelValue', value: string | number | boolean): void
    (e: 'file-change', file: File): void
  }>()

  function updateValue(event: Event) {
    const target = event.target as HTMLInputElement
    emit('update:modelValue', target.value)
  }

  function onFileChange(event: Event) {
    const target = event.target as HTMLInputElement
    if (target.files && target.files.length > 0) {
      emit('file-change', target.files[0])
    }
  }
</script>

<template>
  <div class="form-element">
    <label :for="inputId || undefined">{{ title }}</label>
    <input
      v-if="type === 'file'"
      :id="inputId || undefined"
      type="file"
      :required="obligatory"
      @change="onFileChange"
      accept="image/*"
    />

    <input
      v-else
      :id="inputId || undefined"
      :type="type"
      :value="modelValue"
      :required="obligatory"
      @input="updateValue"
    />
  </div>
</template>

<style scoped>
  .form-element {
    margin-bottom: 1rem;
    display: flex;
    flex-direction: column;
  }

  input {
    padding: 0.5rem;
    font-size: 1rem;
    border: 1px solid #ccc;
    border-radius: 12px;
  }

  label {
    margin-bottom: 0.2rem;
    padding-left: 0.3rem;
    font-weight: bold;
  }
</style>
