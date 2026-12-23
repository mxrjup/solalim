<script setup lang="ts">
  import { computed } from 'vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import type { NetworkResponseDto } from '../types/NetworkResponseDto'
  import { placeOf, statesOf } from '../place'

  const props = defineProps<{
    network: NetworkResponseDto
  }>()

  // The long description is HTML (ADR 0008): the card shows its text only, never the tags.
  const summary = computed(
    () =>
      props.network.shortDescription ||
      (props.network.description
        ? new DOMParser()
            .parseFromString(
              // A space before each block end, so that « Titre » and « Paniers » are not glued together.
              props.network.description.replace(/<\/(p|h2|h3|li|blockquote)>|<br ?\/?>/g, ' $&'),
              'text/html',
            )
            .body.textContent?.trim()
        : ''),
  )
</script>

<template>
  <div class="network">
    <img
      :src="network.imageUrl"
      :alt="`Logo du réseau ${network.name}`"
      class="network-logo"
      loading="lazy"
    />
    <h2>{{ network.name }}</h2>
    <p v-if="statesOf(network).length" class="states">{{ statesOf(network).join(', ') }}</p>
    <div class="lieu">
      <p v-if="!placeOf(network)" class="empty-information">Lieu inconnu</p>
      <p v-else>{{ placeOf(network) }}</p>
    </div>
    <div class="description">
      <h3>Description</h3>
      <p v-if="!summary" class="empty-information">
        Aucune description disponible
      </p>
      <p v-else>{{ summary }}</p>
    </div>
    <div class="button">
      <CustomButton variant="green" :to="`/network/${network.id}`">Voir les détails</CustomButton>
    </div>
  </div>
</template>

<style scoped>
  /* h2 and h3 follow the page h1 (RGAA 9.1); they keep the former h3 and h4 sizes. */
  h2 {
    font-size: 1.17em;
  }

  h3 {
    font-size: 1em;
  }

  .network {
    background-color: var(--color-1);
    border-radius: 2vh;
    padding: 1vh;
    display: flex;
    flex-direction: column;
    align-items: center;
    box-shadow: 0 0.3vh 1.5vh rgba(0, 0, 0, 0.5);
  }

  img.network-logo {
    width: 100%;
    height: 100%;
    object-fit: contain;
    margin-bottom: 1vh;
  }

  .states {
    margin: 0;
    padding: 0.1rem 0.6rem;
    border: 2px solid #333;
    border-radius: 1rem;
    font-weight: bold;
  }

  .lieu {
    margin-top: 0.5vh;
    font-style: italic;
    color: #666;
  }

  .description {
    margin-top: 0.5vh;
    text-align: center;
  }

  .description p {
    display: -webkit-box;
    -webkit-line-clamp: 5; /* Display only 5 lines */
    -webkit-box-orient: vertical;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .button {
    margin-top: 0.5vh;
  }

  .empty-information {
    color: var(--color-6);
    font-style: italic;
  }
</style>
