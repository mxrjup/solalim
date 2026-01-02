<script setup lang="ts">
    import { ref } from 'vue';

    import BaseForm from '../BaseForm.vue';
    import ElementForm from '../ElementForm.vue';

    const formData = ref({
        username: '',
        email: '',
        telephone: '',
        password: '',
        confirmPassword: ''
    });

    function onSubmit() {
        console.log('Form submitted with:', formData.value);
    }
</script>

<template>
    <BaseForm title="Inscription" submitLabel="S'inscrire" @submit="onSubmit">
        <ElementForm
            title="Nom d'utilisateur"
            v-model="formData.username"
            type="text"
        />
        <ElementForm
            title="Email"
            v-model="formData.email"
            type="email"
        />
        <ElementForm
            title="Téléphone"
            v-model="formData.telephone"
            type="tel"
        />
        <ElementForm
            title="Mot de passe"
            v-model="formData.password"
            type="password"
        />
        <ElementForm
            title="Confirmer le mot de passe"
            v-model="formData.confirmPassword"
            type="password"
        />
    </BaseForm>
</template>