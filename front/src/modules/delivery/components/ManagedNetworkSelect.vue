<script setup lang="ts">
  import { nextTick, ref, useId } from 'vue'
  import CustomButton from '@/modules/basic/CustomButton.vue'
  import { apiErrorMessage } from '@/config/axios'
  import { networkApi } from '@/modules/network/services/network.api'
  import type { NetworkResponseDto } from '@/modules/network/types/NetworkResponseDto'

  /** Starts with the network of the page; the others are read on demand only (RGESN). */
  defineProps<{ label: string }>()
  const network = defineModel<NetworkResponseDto>({ required: true })

  const MAX_PAGES = 20
  const id = useId()
  const options = ref<NetworkResponseDto[]>([network.value])
  const select = ref<HTMLSelectElement>()
  const isComplete = ref(false)
  const failure = ref('')
  let isLoading = false

  async function loadOthers() {
    if (isLoading) return
    isLoading = true
    failure.value = ''
    try {
      const found: NetworkResponseDto[] = []
      // shortcut: one call per page, 20 pages at most; add a search when someone manages more networks.
      for (let page = 1; page <= MAX_PAGES; page++) {
        const { items, total } = await networkApi.getManaged(page)
        found.push(...items)
        if (!items.length || found.length >= total) break
      }
      options.value = [network.value, ...found.filter((n) => n.id !== network.value.id)]
      isComplete.value = true
      // The button goes away: the focus goes to the list (RGAA 12.8).
      await nextTick()
      select.value?.focus()
    } catch (e) {
      failure.value = apiErrorMessage(e, 'Impossible de charger vos réseaux. Réessayez.')
    } finally {
      isLoading = false
    }
  }
</script>

<template>
  <div class="field">
    <label :for="id">{{ label }}</label>
    <select :id="id" ref="select" v-model="network">
      <option v-for="n in options" :key="n.id" :value="n">{{ n.name }}</option>
    </select>
    <CustomButton v-if="!isComplete" variant="white" @click="loadOthers">
      Voir mes autres réseaux
    </CustomButton>
    <p v-if="failure" role="alert" class="error">{{ failure }}</p>
  </div>
</template>

<style scoped>
  .field {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-4);
    margin-block: var(--space-4);
  }

  label {
    font-weight: bold;
  }

  select {
    max-width: 100%;
    padding: var(--space-2);
    font: inherit;
  }

  .error {
    margin: 0;
    color: #c00000;
    font-weight: 600;
  }
</style>
