<script setup lang="ts">

const prop = defineProps<{
    to: string;
    img: string;
}>();

</script>

<template>
    <RouterLink :to="to" class="router-button">
        <img v-if="img" :src="img" alt="Button Image" aria-hidden="true" height="1.5rem" />
        <div class="text-content">
            <slot></slot>
        </div>
    </RouterLink>
</template>

<style scoped>

img {
    margin-right: 0.5rem;
    height: 1.5rem;
}

.router-button {
    background-color: var(--color-5);
    color: black;
    border: none;
    padding: 0.5rem 1rem;
    border-radius: 4px;
    cursor: pointer;
    transition: background-color 0.3s ease;
}

.router-button:hover {
    background-color: var(--main-color);
    color:white;
    text-decoration: underline;
}

.router-button.router-link-active {
    background-color: var(--main-color);
    color:white;
    text-decoration: underline;
}

a {
    display: flex;
    align-items: center;
    flex-direction: row;
    margin-left: 1.5rem;
    color: var(--color-4);
    text-decoration: none;
}

</style>