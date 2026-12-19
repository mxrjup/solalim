import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { networkApi } from '../services/network.api'
import PageNetwork from '../views/PageNetwork.vue'
import { network } from './fixtures'

const flags = vi.hoisted(() => ({ parityEnabled: true }))
vi.mock('@/config/features', () => flags)
vi.mock('../services/network.api', () => ({ networkApi: { getPage: vi.fn() } }))
const getPage = vi.mocked(networkApi.getPage)

let mounted: VueWrapper | undefined

async function mountPage() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:p(.*)', component: { template: '<p/>' } }],
  })
  const wrapper = mount(PageNetwork, {
    global: { plugins: [router, pinia] },
    attachTo: document.body,
  })
  mounted = wrapper
  await flushPromises()
  return wrapper
}

describe('PageNetwork search (P30)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    flags.parityEnabled = true
  })
  afterEach(() => mounted?.unmount())

  it('searches from page 1 and says when nothing matches', async () => {
    getPage.mockResolvedValue({ items: [network(1)], total: 1, pageSize: 10 })
    const wrapper = await mountPage()
    getPage.mockResolvedValue({ items: [], total: 0, pageSize: 10 })

    await wrapper.get('input[type="search"]').setValue(' hérault ')
    await wrapper.get('form[role="search"]').trigger('submit')
    await flushPromises()

    expect(getPage).toHaveBeenLastCalledWith(1, undefined, 'hérault')
    expect(wrapper.text()).toContain('Aucun réseau ne correspond à la recherche.')
    expect(wrapper.get('[role="status"]').text()).toBe('0 réseau trouvé')
  })

  it('labels the search field', async () => {
    getPage.mockResolvedValue({ items: [], total: 0, pageSize: 10 })
    const wrapper = await mountPage()
    expect(wrapper.get('label[for="network-search"]').text()).toBe('Rechercher un réseau')
    expect(wrapper.get('#network-search').attributes('aria-describedby')).toBe(
      'network-search-hint',
    )
  })

  it('hides the search while the parity flag is off', async () => {
    flags.parityEnabled = false
    getPage.mockResolvedValue({ items: [], total: 0, pageSize: 10 })
    const wrapper = await mountPage()
    expect(wrapper.find('form[role="search"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Aucun réseau sur cette page.')
  })
})
