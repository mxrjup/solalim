<script setup lang="ts">
  import { useId } from 'vue'

  withDefaults(
    defineProps<{
      title: string
      type?: 'text' | 'email' | 'password' | 'file'
      obligatory?: boolean
      /** Accepted file types, for type="file". */
      accept?: string
      /** Purpose of the field for the browser (RGAA 11.13), e.g. "email", "current-password". */
      autocomplete?: string
    }>(),
    { type: 'text', obligatory: false, accept: undefined, autocomplete: undefined },
  )

  const model = defineModel<string>({ default: '' })
  const emit = defineEmits<{ (e: 'file-change', file: File | null): void }>()

  const inputId = useId()

  function onFileChange(event: Event) {
    emit('file-change', (event.target as HTMLInputElement).files?.[0] ?? null)
  }
</script>

<template>
  <div class="form-element">
    <label :for="inputId">{{ title }}</label>
    <input
      v-if="type === 'file'"
      :id="inputId"
      type="file"
      :accept="accept"
      :required="obligatory"
      @change="onFileChange"
    />
    <input
      v-else
      :id="inputId"
      v-model="model"
      :type="type"
      :required="obligatory"
      :autocomplete="autocomplete"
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
