import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { apiErrorMessage, isNotFound } from '@/config/axios'
import { networkApi } from '../services/network.api'
import type { NetworkResponseDto } from '../types/NetworkResponseDto'

// "Nom : …" links the message to the field (BaseForm, RGAA 11.10).
const DUPLICATE_NAME = { 409: 'Nom : un réseau porte déjà ce nom.' }

export const useNetworkStore = defineStore('network', () => {
  const networks = ref<NetworkResponseDto[]>([])
  const currentNetwork = ref<NetworkResponseDto | null>(null)
  const isLoading = ref(false)
  const error = ref<string | null>(null)
  const currentPage = ref(1)
  /** INSEE code of the region shown; empty: every region. */
  const region = ref('')
  /** Words looked for in the networks (P30, T5); empty: no search. */
  const search = ref('')
  const total = ref(0)
  const pageSize = ref(10)
  const hasNextPage = computed(() => currentPage.value * pageSize.value < total.value)

  let lastFetch = 0

  async function fetchNetworks(page: number) {
    // Only the last call writes: a slow answer for an older region or page is dropped.
    const call = ++lastFetch
    isLoading.value = true
    error.value = null
    try {
      const get = (p: number) =>
        networkApi.getPage(p, region.value || undefined, search.value.trim() || undefined)
      let result = await get(page)
      // Past the end (the last network of the last page was deleted): show the last page.
      const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize))
      if (result.items.length === 0 && page > lastPage) {
        page = lastPage
        result = await get(page)
      }
      if (call !== lastFetch) return
      networks.value = result.items
      total.value = result.total
      pageSize.value = result.pageSize
      currentPage.value = page
    } catch {
      if (call === lastFetch) error.value = 'Erreur lors du chargement des réseaux.'
    } finally {
      if (call === lastFetch) isLoading.value = false
    }
  }

  async function fetchNetwork(id: number) {
    isLoading.value = true
    error.value = null
    currentNetwork.value = null
    try {
      currentNetwork.value = await networkApi.getOne(id)
    } catch (e) {
      error.value = isNotFound(e) ? 'Réseau introuvable.' : 'Erreur lors du chargement du réseau.'
    } finally {
      isLoading.value = false
    }
  }

  // Create, update and delete throw an Error with a readable message: the caller shows it.
  async function addNetwork(form: FormData): Promise<NetworkResponseDto> {
    try {
      return await networkApi.create(form)
    } catch (e) {
      throw new Error(apiErrorMessage(e, 'Impossible de créer le réseau.', DUPLICATE_NAME))
    }
  }

  async function updateNetwork(id: number, form: FormData): Promise<NetworkResponseDto> {
    try {
      currentNetwork.value = await networkApi.update(id, form)
      return currentNetwork.value
    } catch (e) {
      throw new Error(
        apiErrorMessage(e, 'Impossible de modifier le réseau.', {
          ...DUPLICATE_NAME,
          404: 'Ce réseau n’existe plus.',
        }),
      )
    }
  }

  async function deleteNetwork(id: number) {
    try {
      await networkApi.delete(id)
    } catch (e) {
      throw new Error(
        apiErrorMessage(e, 'Impossible de supprimer le réseau.', {
          404: 'Ce réseau n’existe plus.',
          NETWORK_NOT_EMPTY:
            'Ce réseau a des commandes : il ne peut pas être supprimé. Pour le fermer, modifiez-le et décochez « Actif ».',
        }),
      )
    }
    networks.value = networks.value.filter((n) => n.id !== id)
    total.value = Math.max(0, total.value - 1)
    currentNetwork.value = null
  }

  return {
    networks,
    currentNetwork,
    isLoading,
    error,
    currentPage,
    region,
    search,
    total,
    hasNextPage,
    fetchNetworks,
    fetchNetwork,
    addNetwork,
    updateNetwork,
    deleteNetwork,
  }
})
