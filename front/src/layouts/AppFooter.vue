<script setup lang="ts">
  import { RouterLink } from 'vue-router'
  import { parityEnabled } from '@/config/features'
  import { LEGAL_SLUG } from '@/modules/page/types'
  import civam from '@/assets/brand/civam.webp'
  import regionOccitanie from '@/assets/brand/region-occitanie.webp'
  import toulouseMetropole from '@/assets/brand/toulouse-metropole.webp'
  import banquePopulaire from '@/assets/brand/banque-populaire.webp'

  // Sizes from docs/design-system.md (section 2), shown 48 px high: no layout shift.
  const partners = [
    { src: civam, alt: 'Réseau CIVAM', width: 40 },
    { src: regionOccitanie, alt: 'Région Occitanie', width: 48 },
    { src: toulouseMetropole, alt: 'Toulouse Métropole', width: 176 },
    { src: banquePopulaire, alt: 'Fondation Banque Populaire Occitane', width: 120 },
  ]
</script>

<template>
  <footer class="footer">
    <section class="partners" aria-labelledby="partners-title">
      <h2 id="partners-title" class="partners-title">Partenaires</h2>
      <ul>
        <li v-for="p in partners" :key="p.alt">
          <img :src="p.src" :alt="p.alt" :width="p.width" height="48" loading="lazy" />
        </li>
      </ul>
    </section>
    <div class="left-footer-content">
      <p>&copy; 2025 Solalim - Tous droits réservés.</p>
    </div>
    <nav class="right-footer-content" aria-label="Pied de page">
      <template v-if="parityEnabled">
        <RouterLink :to="`/pages/${LEGAL_SLUG}`"><p>Mentions légales</p></RouterLink>
        <RouterLink to="/pages"><p>Pages d'information</p></RouterLink>
      </template>
      <RouterLink to="/privacy"><p>Politique de Confidentialité</p></RouterLink>
      <RouterLink to="/eco-conception"><p>Écoconception</p></RouterLink>
    </nav>
  </footer>
</template>

<style scoped>
  .footer {
    display: flex;
    justify-content: space-between;
    flex-wrap: wrap;
    align-items: center;
    padding: 1rem 2rem;
    background: var(--color-primary);
    color: var(--color-text-inverse);
  }

  .partners {
    flex-basis: 100%;
  }

  .partners-title {
    font-size: var(--font-size-base);
    margin: 0 0 var(--space-2);
  }

  .partners ul {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-4);
    list-style: none;
    margin: 0;
    padding: 0;
  }

  /* Logos on a white tile: never recolored (design system, section 2). */
  .partners li {
    background: var(--color-surface);
    border-radius: var(--radius-sm);
    padding: var(--space-1);
    line-height: 0;
  }

  .right-footer-content {
    display: flex;
    flex-wrap: wrap;
    gap: 1.5rem;
  }

  .right-footer-content p {
    margin: 0;
    margin-left: 1.5rem;
    color: var(--color-text-inverse);
    text-decoration: none;
  }

  a {
    color: var(--color-text-inverse);
    text-decoration: none;
  }

  a:hover {
    text-decoration: underline;
  }
</style>
