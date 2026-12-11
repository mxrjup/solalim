import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { networkApi } from '../services/network.api'
import { useNetworkStore } from '../store'
import PageNetworkUpdate from '../views/PageNetworkUpdate.vue'
import { network } from './fixtures'

vi.mock('../services/network.api', () => ({
  PAGE_SIZE: 10,
  networkApi: { getOne: vi.fn(), update: vi.fn() },
}))

describe('PageNetworkUpdate', () => {
  it('fills the form with the network of the URL, not the one seen before', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    useNetworkStore().currentNetwork = network(1)
    let resolve!: (value: ReturnType<typeof network>) => void
    vi.mocked(networkApi.getOne).mockReturnValue(new Promise((r) => (resolve = r)))

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/network/:id/edit', component: PageNetworkUpdate }],
    })
    await router.push('/network/2/edit')
    const wrapper = mount(PageNetworkUpdate, { global: { plugins: [router, pinia] } })
    await flushPromises()

    // While network 2 loads, no form shows the data of network 1.
    expect(wrapper.find('form').exists()).toBe(false)

    resolve(network(2))
    await flushPromises()

    const values = wrapper
      .findAll('input:not([type=file])')
      .map((i) => (i.element as HTMLInputElement).value)
    expect(values).toEqual(['Réseau 2', 'Lieu 2', 'Description 2'])
  })
})
