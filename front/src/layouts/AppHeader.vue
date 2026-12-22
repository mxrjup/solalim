<script setup lang="ts">
  import { ref } from 'vue'
  import { useRouter } from 'vue-router'
  import { useAuthStore } from '@/modules/auth/store'
  import { can } from '@/modules/auth/permissions'
  import { parityEnabled } from '@/config/features'
  import RouterButton from './RouterButton.vue'

  const isMenuOpen = ref(false)
  const auth = useAuthStore()
  const router = useRouter()
  const logoutError = ref('')

  async function logout() {
    logoutError.value = ''
    try {
      await auth.logout()
      await router.push('/connexion')
    } catch (e) {
      logoutError.value = (e as Error).message
    }
  }

  const closeMenu = () => {
    isMenuOpen.value = false
  }
</script>

<template>
  <header class="header">
    <div class="logo">
      <img src="/plante.webp" alt="" height="40" />
      <p><strong>Solalim</strong></p>
    </div>

    <button
      class="hamburger"
      @click="isMenuOpen = !isMenuOpen"
      aria-label="Menu"
      aria-controls="main-menu"
      :aria-expanded="isMenuOpen"
    >
      <span class="bar"></span>
      <span class="bar"></span>
      <span class="bar"></span>
    </button>

    <nav
      id="main-menu"
      aria-label="Menu principal"
      class="nav-links"
      :class="{ active: isMenuOpen }"
    >
      <div @click="closeMenu" class="nav-wrapper">
        <RouterButton to="/" img="/home.webp">Accueil</RouterButton>
        <RouterButton to="/network" img="/network.webp">Réseaux</RouterButton>
        <RouterButton to="/carte" img="">Carte</RouterButton>
        <RouterButton v-if="!auth.user" to="/connexion" img="">Connexion</RouterButton>
        <template v-else>
          <RouterButton v-if="parityEnabled" to="/mes-commandes" img="">Mes commandes</RouterButton>
          <RouterButton v-if="parityEnabled" to="/messages" img="">Messages</RouterButton>
          <RouterButton
            v-if="parityEnabled && can(auth.user, 'dashboard')"
            to="/administration"
            img=""
            >Administration</RouterButton
          >
          <RouterButton v-if="can(auth.user, 'manageUsers')" to="/comptes" img=""
            >Comptes</RouterButton
          >
          <RouterButton v-if="parityEnabled && can(auth.user, 'readJournal')" to="/journal" img=""
            >Journal</RouterButton
          >
          <!-- « Mon compte » links to the password page. -->
          <RouterButton v-if="parityEnabled" to="/mon-compte" img="">Mon compte</RouterButton>
          <RouterButton v-else to="/mot-de-passe" img="">Mon mot de passe</RouterButton>
          <button type="button" class="logout" @click="logout">Déconnexion</button>
        </template>
        <p v-if="logoutError" role="alert" class="logout-error">{{ logoutError }}</p>
      </div>
    </nav>

    <!-- Outside the menu: always visible, also on a small screen with the menu closed. -->
    <RouterButton to="/aide" class="help-button">Aide</RouterButton>
  </header>
</template>

<style scoped>
  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1rem 2rem;
    background-color: var(--color-surface);
    position: relative;
  }
  .logo {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    z-index: 20;
  }

  .logo img {
    height: 40px;
  }

  .nav-links {
    flex: 1;
    display: flex;
    justify-content: flex-end;
  }

  .nav-wrapper {
    display: flex;
    align-items: center;
    flex-direction: row;
    /* An admin has 9 entries: they go on two lines instead of out of the screen. */
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 1rem;
  }

  .logout {
    margin-left: 1.5rem;
    padding: 0.5rem 1rem;
    border: 1px solid var(--color-border);
    border-radius: 4px;
    background-color: var(--color-surface);
    color: var(--color-text);
    font: inherit;
    cursor: pointer;
  }
  .logout:hover {
    text-decoration: underline;
  }
  .logout-error {
    color: var(--color-error);
  }

  .hamburger {
    display: none;
    flex-direction: column;
    gap: 5px;
    background: none;
    border: none;
    cursor: pointer;
    z-index: 20;
  }

  .bar {
    width: 25px;
    height: 3px;
    background-color: var(--color-text);
    border-radius: 2px;
    transition: 0.3s;
  }

  @media (max-width: 768px) {
    .header {
      padding: 1rem;
    }

    /* No CSS reordering: the visual order stays the tab order (RGAA 12.8). */
    .hamburger {
      display: flex;
      margin-left: auto;
    }

    .help-button {
      margin-left: var(--space-4);
    }

    .nav-links {
      position: absolute;
      top: 100%;
      left: 0;
      width: 100%;
      background-color: var(--color-surface);
      flex-direction: column;
      align-items: center;
      padding: 0;

      max-height: 0;
      overflow: hidden;
      /* Closed menu: its links leave the tab order (RGAA 10.7, 12.8). */
      visibility: hidden;
      /* visibility changes after the closing animation, at once on opening. */
      transition:
        max-height 0.3s ease-out,
        box-shadow 0.3s ease,
        visibility 0s linear 0.3s;
      box-shadow: none;
    }

    .nav-links.active {
      visibility: visible;
      transition-delay: 0s;
      max-height: 40rem;
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
      border-top: 1px solid var(--color-surface-alt);
    }

    .nav-wrapper {
      flex-flow: column nowrap;
      width: 100%;
      padding: 1rem 0;
      gap: 1rem;
    }

    .nav-wrapper :deep(.router-button) {
      width: 80%;
      justify-content: center;
    }
  }
</style>
