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

async function onSubmit() {
        console.log('Form submitted with:', formData.value);
    }
</script>

<template>
    <BaseForm title="Inscription" submitLabel="S'inscrire" note="Tout les champs sont obligatoires" :function="onSubmit">
        <ElementForm
            title="Nom d'utilisateur"
            v-model="formData.username"
            type="text"
            :obligatory="true"
        />
        <ElementForm
            title="Email"
            v-model="formData.email"
            type="email"
            :obligatory="true"
        />
        <ElementForm
            title="Téléphone"
            v-model="formData.telephone"
            type="tel"
            :obligatory="true"
        />
        <ElementForm
            title="Mot de passe"
            v-model="formData.password"
            type="password"
            :obligatory="true"
        />
        <ElementForm
            title="Confirmer le mot de passe"
            v-model="formData.confirmPassword"
            type="password"
            :obligatory="true"
        />
    </BaseForm>
</template>