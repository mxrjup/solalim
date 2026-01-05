<script setup lang="ts">
  import FormLogin from '@/components/form/auth/FormLogin.vue'
</script>
<template>
  <div class="page-login">
    <FormLogin class="form-login" />
  </div>
</template>
<style scoped>
  .form-login {
    display: flex;
    justify-content: center;
    max-width: 800px;
    width: 60%;
  }
  .page-login {
    flex: 1;
    display: grid;
    place-items: center;
    padding: 2rem 1rem;
  }
  @media (max-width: 768px) {
    .form-login {
      width: 90%;
    }
  }
</style>
