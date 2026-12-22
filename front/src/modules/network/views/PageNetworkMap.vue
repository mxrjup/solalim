<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
  // Leaflet loads with this page only (lazy route), not with the rest of the app (RGESN).
  import L from 'leaflet'
  import 'leaflet/dist/leaflet.css'
  import { parityEnabled } from '@/config/features'
  import { producerApi } from '@/modules/producer/services/producer.api'
  import type { ProducerMapPointDto } from '@/modules/producer/types'
  import { mapApi } from '../services/map.api'
  import type { NetworkMapPointDto } from '../types/NetworkMapPointDto'

  const FRANCE: L.LatLngTuple = [46.6, 2.4]
  const points = ref<NetworkMapPointDto[]>([])
  const producers = ref<ProducerMapPointDto[]>([])
  const status = ref('Chargement des réseaux…')
  const error = ref('')
  const container = ref<HTMLElement>()
  const isMapShown = ref(false)
  const hasPoints = computed(() => points.value.length + producers.value.length > 0)
  let map: L.Map | undefined

  const place = (p: NetworkMapPointDto) =>
    p.commune ? `${p.commune.name}, ${p.commune.region.name}` : ''

  const fullName = (p: ProducerMapPointDto) => `${p.firstName} ${p.lastName}`

  onMounted(async () => {
    try {
      // Producers (V2) are an addition: without them the map of networks still works.
      const located = parityEnabled ? producerApi.map().catch(() => null) : Promise.resolve([])
      const networks = await mapApi.points()
      const found = await located
      // Both at once: « Afficher la carte » draws only what is there when it is clicked.
      points.value = networks
      producers.value = found ?? []
      if (found === null) error.value = 'Les producteurs ne se chargent pas. Rechargez la page.'
    } catch {
      status.value = ''
      error.value = 'La carte ne se charge pas. Rechargez la page.'
      return
    }
    const n = points.value.length
    const m = producers.value.length
    status.value =
      n || m
        ? `${n} réseau${n > 1 ? 'x' : ''}${m ? ` et ${m} producteur${m > 1 ? 's' : ''}` : ''} sur la carte.`
        : 'Aucun réseau à afficher.'
  })

  /** The tiles come from OpenStreetMap, a third-party service: the user turns it on (NumÉcoDiag 4.5). */
  async function showMap() {
    isMapShown.value = true
    await nextTick()
    if (!container.value) return
    map = L.map(container.value, { zoomControl: false }).setView(FRANCE, 5)
    // Leaflet's default button titles are in English (RGAA 8.7).
    L.control.zoom({ zoomInTitle: 'Zoomer', zoomOutTitle: 'Dézoomer' }).addTo(map)
    map.on('popupopen', (e) =>
      e.popup
        .getElement()
        ?.querySelector('.leaflet-popup-close-button')
        ?.setAttribute('aria-label', 'Fermer'),
    )
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">contributeurs OpenStreetMap</a>',
    }).addTo(map)
    // Circles need no image file: no extra download, no broken icon path after the build.
    for (const p of points.value)
      L.circleMarker([p.latitude, p.longitude], { radius: 8, color: '#1f6f3f', weight: 2 })
        .bindPopup(`<a href="/network/${p.id}">${escape(p.name)}</a>`)
        .addTo(map)
    // Smaller, and with another colour: the size tells them apart without the colour (RGAA 3.1).
    for (const p of producers.value)
      L.circleMarker([p.latitude, p.longitude], { radius: 4, color: '#8a3b00', weight: 2 })
        .bindPopup(`<a href="/producteurs/${p.id}">${escape(fullName(p))}</a>, producteur`)
        .addTo(map)
    // The button is gone: the focus goes to the map, usable with the keyboard (RGAA 12.8).
    container.value.focus()
  }

  onBeforeUnmount(() => map?.remove())

  // A name is user text: it must not become HTML in the popup.
  function escape(text: string) {
    const div = document.createElement('div')
    div.textContent = text
    return div.innerHTML
  }
</script>

<template>
  <div class="content">
    <h1>Carte des réseaux</h1>
    <p>
      La liste sous la carte donne les mêmes {{ producers.length ? 'points' : 'réseaux' }}.
      Utilisez-la au clavier ou avec un lecteur d'écran.
    </p>
    <p role="status">{{ status }}</p>
    <p v-if="error" role="alert" class="error">{{ error }}</p>
    <!-- The list below is the text alternative of the map: its points are not keyboard targets. -->
    <p v-if="hasPoints && !isMapShown">
      La carte charge ses fonds de plan depuis OpenStreetMap, un service externe.
      <button type="button" class="show-map" @click="showMap">Afficher la carte</button>
    </p>
    <p v-if="producers.length && isMapShown">
      Grands cercles verts : les réseaux. Petits cercles bruns : les producteurs.
    </p>
    <div
      v-if="hasPoints && isMapShown"
      ref="container"
      class="map"
      role="region"
      tabindex="0"
      aria-label="Carte des réseaux"
    ></div>
    <section v-if="points.length" aria-labelledby="list-title">
      <h2 id="list-title">Liste des réseaux de la carte</h2>
      <ul>
        <li v-for="p in points" :key="p.id">
          <RouterLink :to="`/network/${p.id}`">{{ p.name }}</RouterLink>
          <span v-if="p.commune">, {{ place(p) }}</span>
        </li>
      </ul>
    </section>
    <section v-if="producers.length" aria-labelledby="producers-title">
      <h2 id="producers-title">Liste des producteurs de la carte</h2>
      <ul>
        <li v-for="p in producers" :key="p.id">
          <RouterLink :to="`/producteurs/${p.id}`">{{ fullName(p) }}</RouterLink>
          <span v-if="p.networks.length">, {{ p.networks.map((n) => n.name).join(', ') }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
  .content {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    padding: 0 1rem;
    max-width: 60rem;
    margin: 0 auto;
  }

  .map {
    height: 28rem;
    width: 100%;
    border: 1px solid #767676;
  }

  .error {
    color: #b00020;
  }

  .show-map {
    display: block;
    margin-top: 0.5rem;
    padding: 10px 15px;
    background-color: var(--color-2);
    color: white;
    border: none;
    border-radius: 6rem;
    cursor: pointer;
    font-size: 1rem;
  }
</style>
