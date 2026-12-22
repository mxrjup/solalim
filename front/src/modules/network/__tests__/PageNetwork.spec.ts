import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { networkApi } from '../services/network.api'
import PageNetwork from '../views/PageNetwork.vue'
import { network } from './fixtures'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'

const flags = vi.hoisted(() => ({ parityEnabled: true }))
vi.mock('@/config/features', () => flags)
vi.mock('../services/network.api', () => ({ networkApi: { getPage: vi.fn() } }))
const getPage = vi.mocked(networkApi.getPage)

let mounted: VueWrapper | undefined

async function mountPage(me: AuthMeDto | null = null) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().user = me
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

  it('shows the text of a long description on the card, never its tags', async () => {
    getPage.mockResolvedValue({
      items: [{ ...network(1), shortDescription: null, description: '<h2>Titre</h2><p>Paniers &amp; <b>bio</b></p><p>Frais</p>' }],
      total: 1,
      pageSize: 10,
    })
    const wrapper = await mountPage()
    // On the list page the names are h2 and « Description » is h3 (default level).
    expect(wrapper.find('h2.name').exists()).toBe(true)
    expect(wrapper.find('h3.sub').text()).toBe('Description')
    const card = wrapper.get('.description')
    expect(card.text()).toContain('Titre Paniers & bio Frais')
    expect(card.find('h2, b').exists()).toBe(false)
  })

  it('labels the search field', async () => {
    getPage.mockResolvedValue({ items: [], total: 0, pageSize: 10 })
    const wrapper = await mountPage()
    expect(wrapper.get('label[for="network-search"]').text()).toBe('Rechercher un réseau')
    expect(wrapper.get('#network-search').attributes('aria-describedby')).toBe(
      'network-search-hint',
    )
  })

  it('links a manager to the pending candidacies (G2), behind the flag', async () => {
    getPage.mockResolvedValue({ items: [], total: 0, pageSize: 10 })
    const referent = user('NONE', [{ networkId: 3, roles: ['REFERENT'] }])
    const link = 'a[href="/candidatures"]'
    expect((await mountPage(referent)).find(link).exists()).toBe(true)
    mounted?.unmount()
    expect((await mountPage(user())).find(link).exists()).toBe(false)
    mounted?.unmount()
    flags.parityEnabled = false
    expect((await mountPage(referent)).find(link).exists()).toBe(false)
  })

  it('hides the search while the parity flag is off', async () => {
    flags.parityEnabled = false
    getPage.mockResolvedValue({ items: [], total: 0, pageSize: 10 })
    const wrapper = await mountPage()
    expect(wrapper.find('form[role="search"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Aucun réseau sur cette page.')
  })
})
