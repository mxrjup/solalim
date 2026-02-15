<script setup lang="ts">
  import { ref } from 'vue'

  const props = defineProps<{
    title: string
    function: () => Promise<void>
    note?: string
    submitLabel?: string
  }>()

  const message = ref('')
  const isError = ref(false)

  const emit = defineEmits<{
    (e: 'submit'): void
  }>()

  async function handleSubmit(e: Event) {
    e.preventDefault()

    message.value = ''
    isError.value = false

    try {
      await props.function()
      emit('submit')
    } catch (error: unknown) {
      isError.value = true
      if (error instanceof Error) {
        message.value = error.message
      } else {
        message.value = String(error) || 'Une erreur est survenue lors de la soumission.'
      }
    }
  }
</script>

<template>
  <form @submit="handleSubmit" class="base-form">
    <p class="title">{{ title }}</p>

    <slot></slot>

    <p>{{ note }}</p>
    <p v-if="message" :class="{ 'error-msg': isError }">{{ message }}</p>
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
    background-color: var(--main-color);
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
  }
  .error-msg {
    color: red;
    font-size: 0.9rem;
    text-align: center;
  }
</style>
