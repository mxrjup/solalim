import { defineStore } from 'pinia'
import { ref } from 'vue'
import { networkApi } from '../services/network.api'
import type { NetworkResponseDto } from '../types/NetworkResponseDto'
import type { NetworkRequestDto } from '../types/NetworkRequestDto'

export const useNetworkStore = defineStore('network', () => {
  const networks = ref<NetworkResponseDto[]>([])
  const currentNetwork = ref<NetworkResponseDto | null>(null)
  const isLoading = ref<boolean>(false)
  const error = ref<string | null>(null)
  const currentPage = ref<number>(1)

  async function fetchNetworks(page: number = 1) {
    isLoading.value = true
    error.value = null
    try {
      networks.value = await networkApi.getAll(page)
    } catch (e) {
      if (e instanceof Error && e.message.includes('404')) {
        error.value = 'Aucun réseau trouvé'
      } else {
        error.value = 'Erreur lors du chargement des réseaux'
      }
      console.error(e)
    } finally {
      isLoading.value = false
      currentPage.value = page
    }
  }

  async function fetchNetwork(id: number) {
    isLoading.value = true
    error.value = null
    try {
      currentNetwork.value = await networkApi.getOne(id)
    } catch (e) {
      error.value = 'Erreur lors du chargement du réseau'
      console.error(e)
    } finally {
      isLoading.value = false
    }
  }

  async function addNetwork(formData: FormData) {
    isLoading.value = true

    const data: NetworkRequestDto = createRequestDto(formData)

    try {
      const newNetwork = await networkApi.create(data)
      networks.value.unshift(newNetwork)
    } catch (e) {
      error.value = 'Impossible de créer le réseau'
      throw e
    } finally {
      isLoading.value = false
    }
  }

  async function updateNetwork(id: number, formData: FormData) {
    console.log('Updating network with ID:', id)
    isLoading.value = true

    const data: NetworkRequestDto = createRequestDto(formData)
    console.log('Updating network with data:', data)
    try {
      const updatedNetwork = await networkApi.update(id, data)
      const index = networks.value.findIndex((n) => n.id === id)
      if (index !== -1) {
        networks.value[index] = updatedNetwork
      }
    } catch (e) {
      error.value = 'Impossible de mettre à jour le réseau'
      throw e
    } finally {
      isLoading.value = false
    }
  }

  async function deleteNetwork(id: number) {
    isLoading.value = true

    try {
      await networkApi.delete(id)
      networks.value = networks.value.filter((n) => n.id !== id)
    } catch (e) {
      error.value = 'Impossible de supprimer le réseau'
      throw e
    } finally {
      isLoading.value = false
    }
  }

  return {
    networks,
    error,
    currentNetwork,
    isLoading,
    currentPage,
    fetchNetworks,
    fetchNetwork,
    addNetwork,
    updateNetwork,
    deleteNetwork,
  }
})

function createRequestDto(formData: FormData): NetworkRequestDto {
  return {
    name: formData.get('name') as string,
    description: formData.get('description') as string,
    location: formData.get('location') as string,
    file: formData.get('file') as File | null,
  }
}
