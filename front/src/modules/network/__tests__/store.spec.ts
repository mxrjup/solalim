import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { networkApi } from '../services/network.api'
import { useNetworkStore } from '../store'
import { axiosError, network } from './fixtures'

vi.mock('../services/network.api', () => ({
  networkApi: {
    getPage: vi.fn(),
    getOne: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}))

const mockedApi = vi.mocked(networkApi)

describe('useNetworkStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  describe('fetchNetworks', () => {
    it('stores the page and its number', async () => {
      mockedApi.getPage.mockResolvedValue({ items: [network(1)], total: 1, pageSize: 10 })
      const store = useNetworkStore()

      await store.fetchNetworks(2)

      expect(store.networks).toEqual([network(1)])
      expect(store.currentPage).toBe(2)
      expect(store.isLoading).toBe(false)
      expect(store.error).toBeNull()
    })

    it('asks only the networks of the chosen region', async () => {
      mockedApi.getPage.mockResolvedValue({ items: [], total: 0, pageSize: 10 })
      const store = useNetworkStore()
      store.region = '76'

      await store.fetchNetworks(1)

      expect(mockedApi.getPage).toHaveBeenCalledWith(1, '76', undefined)
    })

    it('sends the trimmed search words, and nothing for a search of spaces', async () => {
      mockedApi.getPage.mockResolvedValue({ items: [], total: 0, pageSize: 10 })
      const store = useNetworkStore()

      store.search = '  hérault '
      await store.fetchNetworks(1)
      expect(mockedApi.getPage).toHaveBeenLastCalledWith(1, undefined, 'hérault')

      store.search = '   '
      await store.fetchNetworks(1)
      expect(mockedApi.getPage).toHaveBeenLastCalledWith(1, undefined, undefined)
    })

    it('keeps the answer of the last call when an older one comes late', async () => {
      let slow!: (v: {
        items: ReturnType<typeof network>[]
        total: number
        pageSize: number
      }) => void
      mockedApi.getPage
        .mockReturnValueOnce(new Promise((r) => (slow = r)))
        .mockResolvedValueOnce({ items: [network(2)], total: 1, pageSize: 10 })
      const store = useNetworkStore()

      const old = store.fetchNetworks(1)
      await store.fetchNetworks(1)
      slow({ items: [network(1)], total: 1, pageSize: 10 })
      await old

      expect(store.networks).toEqual([network(2)])
    })

    it('has a next page only before the last one', async () => {
      const store = useNetworkStore()
      mockedApi.getPage.mockResolvedValue({ items: [network(1)], total: 20, pageSize: 10 })
      await store.fetchNetworks(1)
      expect(store.hasNextPage).toBe(true)

      await store.fetchNetworks(2)
      expect(store.hasNextPage).toBe(false)
    })

    it('shows the last page when the asked page is past the end', async () => {
      const store = useNetworkStore()
      mockedApi.getPage
        .mockResolvedValueOnce({ items: [], total: 10, pageSize: 10 })
        .mockResolvedValueOnce({ items: [network(10)], total: 10, pageSize: 10 })

      await store.fetchNetworks(2)

      expect(mockedApi.getPage).toHaveBeenLastCalledWith(1, undefined, undefined)
      expect(store.currentPage).toBe(1)
      expect(store.networks).toEqual([network(10)])
      expect(store.hasNextPage).toBe(false)
    })

    it('keeps page 1 when there is no network at all', async () => {
      const store = useNetworkStore()
      mockedApi.getPage.mockResolvedValue({ items: [], total: 0, pageSize: 10 })

      await store.fetchNetworks(1)

      expect(mockedApi.getPage).toHaveBeenCalledTimes(1)
      expect(store.currentPage).toBe(1)
      expect(store.hasNextPage).toBe(false)
    })

    it('keeps the current page and shows an error when the call fails', async () => {
      mockedApi.getPage.mockRejectedValue(axiosError(500))
      const store = useNetworkStore()

      await store.fetchNetworks(3)

      expect(store.currentPage).toBe(1)
      expect(store.error).toBe('Erreur lors du chargement des réseaux.')
      expect(store.isLoading).toBe(false)
    })
  })

  describe('fetchNetwork', () => {
    it('replaces the previous network', async () => {
      const store = useNetworkStore()
      store.currentNetwork = network(1)
      mockedApi.getOne.mockResolvedValue(network(2))

      const pending = store.fetchNetwork(2)
      expect(store.currentNetwork).toBeNull()
      await pending

      expect(store.currentNetwork).toEqual(network(2))
    })

    it('says when the network does not exist', async () => {
      mockedApi.getOne.mockRejectedValue(axiosError(404))
      const store = useNetworkStore()

      await store.fetchNetwork(9)

      expect(store.error).toBe('Réseau introuvable.')
      expect(store.currentNetwork).toBeNull()
    })
  })

  describe('addNetwork and updateNetwork', () => {
    it('return the saved network', async () => {
      mockedApi.create.mockResolvedValue(network(5))
      mockedApi.update.mockResolvedValue(network(5))
      const store = useNetworkStore()
      const form = new FormData()

      await expect(store.addNetwork(form)).resolves.toEqual(network(5))
      await expect(store.updateNetwork(5, form)).resolves.toEqual(network(5))
      expect(mockedApi.update).toHaveBeenCalledWith(5, form)
      expect(store.currentNetwork).toEqual(network(5))
    })

    it('throw a French message so the form can show it', async () => {
      mockedApi.create.mockRejectedValue(axiosError(409, 'A network with this name already exists'))
      mockedApi.update.mockRejectedValue(axiosError(400, ['name should not be empty', 'x']))
      const store = useNetworkStore()

      await expect(store.addNetwork(new FormData())).rejects.toThrow(
        'Nom : un réseau porte déjà ce nom.',
      )
      // One unknown message: no English text, a generic French one.
      await expect(store.updateNetwork(1, new FormData())).rejects.toThrow(
        'Certaines données sont invalides. Vérifiez le formulaire.',
      )
    })

    it('fall back to a generic message for an unknown error', async () => {
      mockedApi.create.mockRejectedValue(new Error('boom'))
      const store = useNetworkStore()

      await expect(store.addNetwork(new FormData())).rejects.toThrow(
        'Impossible de créer le réseau.',
      )
    })

    it('says the network is gone when the update gets a 404', async () => {
      mockedApi.update.mockRejectedValue(axiosError(404, 'Network not found'))
      const store = useNetworkStore()

      await expect(store.updateNetwork(1, new FormData())).rejects.toThrow(
        'Ce réseau n’existe plus.',
      )
    })
  })

  describe('deleteNetwork', () => {
    it('removes the network from the list', async () => {
      mockedApi.delete.mockResolvedValue()
      const store = useNetworkStore()
      store.networks = [network(1), network(2)]
      store.total = 11
      store.currentNetwork = network(1)

      await store.deleteNetwork(1)

      expect(mockedApi.delete).toHaveBeenCalledWith(1)
      expect(store.networks).toEqual([network(2)])
      expect(store.currentNetwork).toBeNull()
      expect(store.total).toBe(10)
    })

    it('keeps the list when the API refuses', async () => {
      mockedApi.delete.mockRejectedValue(axiosError(404, 'Network not found'))
      const store = useNetworkStore()
      store.networks = [network(1)]

      await expect(store.deleteNetwork(1)).rejects.toThrow('Ce réseau n’existe plus.')
      expect(store.networks).toEqual([network(1)])
    })

    it('says why a network with orders stays, and what to do (#433)', async () => {
      const notEmpty = axiosError(409)
      Object.assign(notEmpty.response.data, { code: 'NETWORK_NOT_EMPTY' })
      mockedApi.delete.mockRejectedValue(notEmpty)
      await expect(useNetworkStore().deleteNetwork(1)).rejects.toThrow(
        'Ce réseau a des commandes : il ne peut pas être supprimé.',
      )
    })
  })
})
