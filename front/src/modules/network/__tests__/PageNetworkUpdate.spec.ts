import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { networkApi } from '../services/network.api'
import { useNetworkStore } from '../store'
import PageNetworkUpdate from '../views/PageNetworkUpdate.vue'
import { montpellier, network } from './fixtures'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'

vi.mock('../services/network.api', () => ({
  networkApi: { getOne: vi.fn(), update: vi.fn() },
}))

describe('PageNetworkUpdate', () => {
  it('fills the form with the network of the URL, not the one seen before', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore().user = user('NATIONAL_ADMIN')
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

    resolve({ ...network(2), shortDescription: 'Court 2', active: false })
    await flushPromises()

    const values = wrapper
      .findAll('input:not([type=file]):not([type=checkbox]):not([type=search])')
      .map((i) => (i.element as HTMLInputElement).value)
    // The last one is the position, empty here: the network has none.
    expect(values).toEqual(['Réseau 2', 'Court 2', ''])
    expect(wrapper.find('.rich-text-input').text()).toBe('Description 2')
    const checked = wrapper
      .findAll('input[type=checkbox]')
      .map((i) => (i.element as HTMLInputElement).checked)
    expect(checked).toEqual([true, false])
  })

  it('sends a regional admin out of the network region to the 403 page', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    useAuthStore().user = {
      ...user('REGIONAL_ADMIN'),
      regions: [{ id: 1, code: '11', name: 'Île-de-France', open: true, openedAt: null }],
    }
    vi.mocked(networkApi.getOne).mockResolvedValue({ ...network(2), commune: montpellier })
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/network/:id/edit', component: PageNetworkUpdate },
        { path: '/interdit', component: { template: '<p>interdit</p>' } },
      ],
    })
    await router.push('/network/2/edit')
    mount(PageNetworkUpdate, { global: { plugins: [router, pinia] } })
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/interdit')
  })
})
