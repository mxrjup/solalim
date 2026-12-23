<script setup lang="ts">
  import { defineAsyncComponent, h, ref, watch } from 'vue'
  import { parityEnabled } from '@/config/features'
  import { useAuthStore } from '@/modules/auth/store'
  import RichText from '@/modules/basic/RichText.vue'
  import { pageApi } from '@/modules/page/services/page.api'
  import { HOME_SLUG, type PageDto } from '@/modules/page/types'

  // Its own chunk: a visitor does not download it (RGESN).
  const HomeNetworks = defineAsyncComponent({
    loader: () => import('@/modules/network/components/HomeNetworks.vue'),
    errorComponent: () =>
      h('p', { role: 'alert' }, "Vos réseaux n'ont pas pu être chargés. Rechargez la page."),
  })

  // Visitors also see the networks they can join (V1). Its own chunk too.
  const VisitorNetworks = defineAsyncComponent({
    loader: () => import('@/modules/network/components/VisitorNetworks.vue'),
    errorComponent: () =>
      h('p', { role: 'alert' }, "Les réseaux n'ont pas pu être chargés. Rechargez la page."),
  })

  // Home text edited by a national admin (V1). Without one, or when the API fails: the text below.
  const text = ref<PageDto | null>(null)
  const isReady = ref(!parityEnabled)
  const auth = useAuthStore()

  // Someone logged in sees their networks instead of the text (C1). The text is read when the session ends.
  watch(
    () => !!auth.user,
    async (isLoggedIn) => {
      if (!parityEnabled || isLoggedIn) return
      text.value = await pageApi.get(HOME_SLUG).catch(() => null)
      isReady.value = true
    },
    { immediate: true },
  )
</script>

<template>
  <h1>Circuit court Civam</h1>
  <HomeNetworks v-if="parityEnabled && auth.user" />
  <div v-else class="home">
    <div v-if="text" class="text">
      <h2>{{ text.title }}</h2>
      <RichText :html="text.body" />
    </div>
    <div v-else class="text" :class="{ waiting: !isReady }">
      <h2>Bienvenue !</h2>
      <div class="description">
        <p>
          Sur le site de commande dédié aux groupements d'achats citoyens. Historiquement, il est
          issu d'une volonté de l'association Caracole de bénéficier d'un outil en Open Source qui
          facilite les démarches citoyennes autour de l'alimentation durable, la création de liens
          sociaux et l'essaimage des initiatives citoyennes.
        </p>
        <p>
          Le site vous permet d'organiser vos commandes pour les groupements d'achats citoyens mais
          aussi de commander vos produits préférés en tant qu'acheteurs.
        </p>
        <p>On espère que vous y serez confortablement installés !</p>
      </div>
    </div>
    <!-- 900 px WebP (105 KB) instead of the 4143 px JPEG (884 KB): RGESN 5.1, 5.2 and 6.5. -->
    <img
      src="../assets/basket.webp"
      alt="Illustration de panier"
      class="basket-img"
      width="900"
      height="605"
    />
  </div>
  <VisitorNetworks v-if="parityEnabled && !auth.user" />
</template>

<style scoped>
  h1 {
    color: var(--color-2);
    text-align: center;
    margin-top: 2rem;
  }
  .home {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 2rem;
    gap: 2rem;
    box-shadow: 0px 4px 8px rgba(0, 0, 0, 0.2);
    background-color: white;
    border-radius: 2rem;
  }

  .text {
    flex: 1;
  }

  /* Keeps its place while the edited text loads: no jump, no text that changes under the reader. */
  .waiting {
    visibility: hidden;
  }

  .basket-img {
    width: 45%;
    height: auto;
    border-radius: 8px;
    box-shadow: 0 4px 8px rgba(0, 0, 0, 0.1);
  }

  p,
  .text :deep(.rich-text) {
    font-size: 1.2rem;
    line-height: 1.6;
    color: var(--color-4);
  }

  @media (max-width: 768px) {
    .home {
      flex-direction: column;
    }

    .basket-img {
      width: 100%;
    }
  }
</style>
