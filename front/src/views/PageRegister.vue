<script setup lang="ts">
  import FormRegister from '@/components/form/auth/FormRegister.vue'
</script>
<template>
  <div class="page-register">
    <FormRegister class="form-register" />
  </div>
</template>
<style scoped>
  .form-register {
    display: flex;
    justify-content: center;
    width: 60%;
  }
  .page-register {
    flex: 1;
    display: grid;
    place-items: center;
    padding: 2rem 1rem;
  }
  @media (max-width: 768px) {
    .form-register {
      width: 90%;
    }
  }
</style>
