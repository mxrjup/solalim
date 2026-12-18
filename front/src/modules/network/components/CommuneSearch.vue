<script setup lang="ts">
  import { computed, ref, useId } from 'vue'
  import { networkApi } from '../services/network.api'
  import type { CommuneDto } from '../types/NetworkResponseDto'

  // A text field and a list of buttons, not an ARIA combobox: plain controls work the same with
  // every screen reader and keyboard (RGAA 7.1). The status line reads out the results (RGAA 7.5).
  const props = defineProps<{
    /** Only these regions (INSEE codes) are offered; left out: every region. */
    regionCodes?: string[]
    required?: boolean
  }>()
  const model = defineModel<CommuneDto | null>({ default: null })

  const DELAY_MS = 300
  const id = useId()
  const input = ref<HTMLInputElement>()
  const query = ref('')
  const found = ref<CommuneDto[]>([])
  const status = ref('')
  let timer: ReturnType<typeof setTimeout> | undefined

  const results = computed(() =>
    props.regionCodes
      ? found.value.filter((c) => props.regionCodes!.includes(c.region.code))
      : found.value,
  )

  const describe = (c: CommuneDto) =>
    `${c.name} (${c.code}), département ${c.department}, ${c.region.name}`

  function onInput() {
    clearTimeout(timer)
    const q = query.value.trim()
    found.value = []
    status.value = ''
    if (q.length < 2) {
      status.value = q ? 'Tapez au moins 2 caractères.' : ''
      return
    }
    timer = setTimeout(() => search(q), DELAY_MS)
  }

  async function search(q: string) {
    try {
      const communes = await networkApi.searchCommunes(q)
      if (q !== query.value.trim()) return // A newer search is on its way.
      found.value = communes
      const n = results.value.length
      // shortcut: the API gives 20 communes for all of France, filtered here; add a region filter to /communes if regional admins miss communes.
      status.value =
        n === 0 && communes.length
          ? 'Aucune commune de vos régions trouvée. Tapez plus de lettres du nom.'
          : n === 0
            ? 'Aucune commune trouvée.'
            : `${n} commune${n > 1 ? 's' : ''} trouvée${n > 1 ? 's' : ''}. Choisissez-la dans la liste.`
    } catch {
      if (q !== query.value.trim()) return
      status.value = 'La recherche de commune a échoué. Réessayez.'
    }
  }

  // Enter searches now instead of sending the form with no commune chosen (RGAA 11.10).
  function searchNow() {
    clearTimeout(timer)
    const q = query.value.trim()
    if (q.length >= 2) void search(q)
  }

  function choose(commune: CommuneDto) {
    model.value = commune
    query.value = ''
    found.value = []
    status.value = `Commune choisie : ${commune.name}.`
    // The list disappears: the focus goes back to the field instead of being lost.
    input.value?.focus()
  }
</script>

<template>
  <div class="commune-search">
    <label :for="id">Commune (nom ou code INSEE){{ required ? ', obligatoire' : '' }}</label>
    <input
      :id="id"
      ref="input"
      v-model="query"
      type="search"
      autocomplete="off"
      :aria-describedby="`${id}-chosen`"
      @input="onInput"
      @keydown.enter.prevent="searchNow"
    />
    <p :id="`${id}-chosen`" class="chosen">
      {{ model ? `Commune choisie : ${describe(model)}` : 'Aucune commune choisie.' }}
    </p>
    <p role="status" class="status">{{ status }}</p>
    <ul v-if="results.length" :aria-label="`Communes trouvées pour « ${query.trim()} »`">
      <li v-for="commune in results" :key="commune.code">
        <button type="button" @click="choose(commune)">{{ describe(commune) }}</button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
  .commune-search {
    margin-bottom: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  label {
    padding-left: 0.3rem;
    font-weight: bold;
  }

  input {
    padding: 0.5rem;
    font-size: 1rem;
    border: 1px solid #767676;
    border-radius: 12px;
  }

  p {
    margin: 0;
    padding-left: 0.3rem;
  }

  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  button {
    width: 100%;
    text-align: left;
    padding: 0.5rem;
    font-size: 1rem;
    background: white;
    border: 1px solid #767676;
    border-radius: 8px;
    cursor: pointer;
  }
</style>
