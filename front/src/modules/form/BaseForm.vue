<script setup lang="ts">
  import { provide, reactive, ref } from 'vue'
  import { FIELD_ERRORS, errorsByField } from './fieldErrors'

  const props = defineProps<{
    title: string
    /** Called on submit. A thrown Error's message is shown to the user. */
    action: () => Promise<void>
    note?: string
    submitLabel?: string
  }>()

  const message = ref('')
  // Not `disabled` on the button: the keyboard focus would be lost after an error (RGAA 12.8).
  // A second click during the call is ignored.
  let isSubmitting = false
  const fieldErrors = reactive(new Map<string, string>())
  provide(FIELD_ERRORS, fieldErrors)

  async function handleSubmit() {
    if (isSubmitting) return
    message.value = ''
    fieldErrors.clear()
    isSubmitting = true
    try {
      await props.action()
    } catch (error: unknown) {
      message.value =
        error instanceof Error ? error.message : 'Une erreur est survenue lors de l’envoi.'
      for (const [field, text] of errorsByField(message.value)) fieldErrors.set(field, text)
    } finally {
      isSubmitting = false
    }
  }
</script>

<template>
  <form @submit.prevent="handleSubmit" class="base-form">
    <h2 class="title">{{ title }}</h2>
    <p class="hint">Les champs marqués d’un astérisque (*) sont obligatoires.</p>

    <slot></slot>

    <p v-if="note">{{ note }}</p>
    <p v-if="message" class="error-msg" role="alert">{{ message }}</p>
    <button type="submit">{{ submitLabel || 'Envoyer' }}</button>
  </form>
</template>

<style scoped>
  form {
    display: flex;
    padding: 20px;
    border: 1px solid #ccc;
    border-radius: 8px;
    background-color: #f9f9f9;
    box-shadow: 0px 4px 8px rgba(0, 0, 0, 0.2);
    flex-direction: column;
    gap: 1rem;
    box-sizing: border-box;
  }
  button {
    flex: 1;
    padding: 10px 15px;
    background-color: var(--color-2);
    color: white;
    border: none;
    border-radius: 6rem;
    cursor: pointer;
    font-size: 1rem;
  }
  .title {
    font-size: 1.7rem;
    font-weight: bold;
    color: var(--color-4);
    margin: 0;
  }
  .hint {
    margin: 0;
  }
  .error-msg {
    color: #c00000;
    font-size: 0.9rem;
    text-align: center;
  }
</style>
