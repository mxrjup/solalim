<script setup lang="ts">

const props = defineProps<{
    title: string;
    function: () => void;
    submitLabel?: string;
}>();

let message = 'Tous les champs sont obligatoires.';

const emit = defineEmits<{
  (e: 'submit'): void;
}>();

function handleSubmit(e: Event) {
  e.preventDefault();
  try {
    props.function();
  } catch (error) {
    message = 'Une erreur est survenue lors de la soumission du formulaire.';
    return;
  } 
  emit('submit');     
}
</script>

<template>
    <form @submit="handleSubmit" class="base-form">
        <p class="title">{{ title }}</p>
        
        <slot></slot>

        <p>{{ message }}</p>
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
</style>