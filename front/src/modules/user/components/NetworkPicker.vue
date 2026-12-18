<script setup lang="ts">
  import { onBeforeUnmount, ref, useId } from 'vue'
  import { userApi } from '../services/user.api'
  import type { NetworkOptionDto } from '../types'

  // Same pattern as the commune search (T23): a field, a list of buttons and a status line
  // read out by screen readers (RGAA 7.1, 7.5). Chosen networks can be removed one by one.
  defineProps<{ required?: boolean }>()
  const chosen = defineModel<NetworkOptionDto[]>({ default: () => [] })

  const DELAY_MS = 300
  const id = useId()
  const input = ref<HTMLInputElement>()
  const query = ref('')
  const found = ref<NetworkOptionDto[]>([])
  const status = ref('')
  let timer: ReturnType<typeof setTimeout> | undefined
  onBeforeUnmount(() => clearTimeout(timer))

  const describe = (n: NetworkOptionDto) =>
    n.commune ? `${n.name} (${n.commune.name}, ${n.commune.region.name})` : n.name

  function onInput() {
    clearTimeout(timer)
    found.value = []
    status.value = ''
    timer = setTimeout(() => search(query.value.trim()), DELAY_MS)
  }

  // Enter searches now instead of sending the form (RGAA 11.10).
  function searchNow() {
    clearTimeout(timer)
    void search(query.value.trim())
  }

  async function search(q: string) {
    try {
      const options = await userApi.networkOptions(q)
      if (q !== query.value.trim()) return // A newer search is on its way.
      found.value = options.filter((o) => !chosen.value.some((c) => c.id === o.id))
      const n = found.value.length
      status.value = n
        ? `${n} réseau${n > 1 ? 'x' : ''} trouvé${n > 1 ? 's' : ''}.`
        : 'Aucun réseau trouvé.'
    } catch {
      if (q === query.value.trim()) status.value = 'La recherche de réseau a échoué. Réessayez.'
    }
  }

  function add(network: NetworkOptionDto) {
    chosen.value = [...chosen.value, network]
    found.value = found.value.filter((n) => n.id !== network.id)
    status.value = `${network.name} ajouté.`
    input.value?.focus()
  }

  function remove(network: NetworkOptionDto) {
    chosen.value = chosen.value.filter((n) => n.id !== network.id)
    status.value = `${network.name} retiré.`
    input.value?.focus()
  }
</script>

<template>
  <div class="network-picker">
    <label :for="id"
      >Réseaux dont le compte est référent{{ required ? ', au moins un' : ' (facultatif)' }}</label
    >
    <input
      :id="id"
      ref="input"
      v-model="query"
      type="search"
      autocomplete="off"
      :aria-required="required"
      placeholder="Début du nom du réseau"
      @input="onInput"
      @keydown.enter.prevent="searchNow"
    />
    <p role="status" class="status">{{ status }}</p>
    <ul v-if="found.length" aria-label="Réseaux trouvés">
      <li v-for="network in found" :key="network.id">
        <button type="button" @click="add(network)">Ajouter {{ describe(network) }}</button>
      </li>
    </ul>
    <p v-if="!chosen.length" class="none">Aucun réseau choisi.</p>
    <ul v-else aria-label="Réseaux choisis">
      <li v-for="network in chosen" :key="network.id" class="chosen">
        {{ describe(network) }}
        <button type="button" @click="remove(network)">Retirer {{ describe(network) }}</button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
  .network-picker {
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

  .chosen {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    padding-left: 0.3rem;
  }

  button {
    text-align: left;
    padding: 0.4rem 0.6rem;
    font-size: 1rem;
    background: white;
    border: 1px solid #767676;
    border-radius: 8px;
    cursor: pointer;
  }
</style>
