import { defineStore } from 'pinia'
import { ref } from 'vue'
import { apiErrorMessage, isNotFound } from '@/config/axios'
import { networkApi } from '../services/network.api'
import type { NetworkResponseDto } from '../types/NetworkResponseDto'

const DUPLICATE_NAME = { 409: 'Un réseau porte déjà ce nom.' }

export const useNetworkStore = defineStore('network', () => {
  const networks = ref<NetworkResponseDto[]>([])
  const currentNetwork = ref<NetworkResponseDto | null>(null)
  const isLoading = ref(false)
  const error = ref<string | null>(null)
  const currentPage = ref(1)

  async function fetchNetworks(page: number) {
    isLoading.value = true
    error.value = null
    try {
      // shortcut: the total is not used yet; T26 (#117) uses it for the last page.
      networks.value = (await networkApi.getPage(page)).items
      currentPage.value = page
    } catch {
      error.value = 'Erreur lors du chargement des réseaux.'
    } finally {
      isLoading.value = false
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
        }),
      )
    }
    networks.value = networks.value.filter((n) => n.id !== id)
    currentNetwork.value = null
  }

  return {
    networks,
    currentNetwork,
    isLoading,
    error,
    currentPage,
    fetchNetworks,
    fetchNetwork,
    addNetwork,
    updateNetwork,
    deleteNetwork,
  }
})
