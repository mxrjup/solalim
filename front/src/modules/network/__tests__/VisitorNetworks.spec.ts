import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  enableAutoUnmount,
  flushPromises,
  mount,
  RouterLinkStub,
  type VueWrapper,
} from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import { deliveryApi } from '@/modules/delivery/services/delivery.api'
import { pageApi } from '@/modules/page/services/page.api'
import PageHome from '@/views/PageHome.vue'
import { networkApi } from '../services/network.api'
import { axiosError, montpellier, network } from './fixtures'

const flags = vi.hoisted(() => ({ parityEnabled: true }))
vi.mock('@/config/features', () => flags)
vi.mock('../services/network.api', () => ({ networkApi: { getPage: vi.fn() } }))
vi.mock('@/modules/delivery/services/delivery.api', () => ({ deliveryApi: { list: vi.fn() } }))
vi.mock('@/modules/page/services/page.api', () => ({ pageApi: { get: vi.fn() } }))

enableAutoUnmount(afterEach)

beforeEach(() => {
  vi.resetAllMocks()
  flags.parityEnabled = true
  setActivePinia(createPinia())
  useAuthStore().user = null
  vi.mocked(pageApi.get).mockRejectedValue(axiosError(404))
})

async function openHome() {
  const wrapper = mount(PageHome, {
    global: { stubs: { RouterLink: RouterLinkStub } },
    attachTo: document.body,
  })
  // The networks are in their own chunk.
  await vi.dynamicImportSettled()
  await flushPromises()
  return wrapper
}

describe('Home page of a visitor: the networks to join (V1)', () => {
  it('lists the networks with their place and short description, and « Rejoindre » leads to the login', async () => {
    vi.mocked(networkApi.getPage).mockResolvedValue({
      items: [{ ...network(4), commune: montpellier, shortDescription: 'Paniers bio' }, network(5)],
      total: 2,
      pageSize: 10,
    })
    const wrapper = await openHome()

    expect(wrapper.find('h2#rejoindre-titre').text()).toBe('Rejoindre un réseau')
    expect(wrapper.get('[role=status]').text()).toBe('2 réseaux')
    const first = wrapper.findAll('li')[0]!
    // The names sit under the h2 of the section (RGAA 9.1).
    expect(first.find('h3.name').text()).toBe('Réseau 4')
    expect(first.find('h4.sub').text()).toBe('Description')
    expect(
      first.findAllComponents(RouterLinkStub).find((l: VueWrapper) => l.text() === 'Voir les détails')!
        .attributes('aria-label'),
    ).toBe('Voir les détails du réseau Réseau 4')
    expect(first.text()).toContain('Montpellier, département 34, Occitanie')
    expect(first.text()).toContain('Paniers bio')
    const join = first.findAllComponents(RouterLinkStub).find((l: VueWrapper) => l.text() === 'Rejoindre')!
    expect(join.props('to')).toBe('/connexion?redirect=/network/4')
    expect(join.attributes('aria-label')).toBe('Rejoindre le réseau Réseau 4')
    expect(networkApi.getPage).toHaveBeenCalledWith(1)
  })

  it('moves to the next page, and retries a page that failed', async () => {
    vi.mocked(networkApi.getPage)
      .mockResolvedValueOnce({ items: [network(1)], total: 12, pageSize: 10 })
      .mockRejectedValueOnce(axiosError(500))
      .mockResolvedValueOnce({ items: [network(11)], total: 12, pageSize: 10 })
    const wrapper = await openHome()
    const button = (name: string) => wrapper.findAll('button').find((b) => b.text() === name)!

    await button('Suivant').trigger('click')
    await flushPromises()
    expect(wrapper.get('.visitor-networks [role=alert]').text()).toContain('Impossible de charger')
    // The list and the selector stay: the focus is not lost (RGAA 12.8).
    expect(wrapper.find('li').text()).toContain('Réseau 1')
    expect(button('Suivant')).toBeDefined()

    await button('Réessayer').trigger('click')
    expect(document.activeElement).toBe(wrapper.get('#rejoindre-titre').element)
    await flushPromises()
    expect(networkApi.getPage).toHaveBeenLastCalledWith(2)
    expect(wrapper.find('[role=alert]').exists()).toBe(false)
    expect(wrapper.find('li').text()).toContain('Réseau 11')
  })

  it('says when there is no network yet', async () => {
    vi.mocked(networkApi.getPage).mockResolvedValue({ items: [], total: 0, pageSize: 10 })
    expect((await openHome()).text()).toContain("Il n'y a pas encore de réseau.")
  })

  it('shows nothing of it until the parity release, nor to someone logged in', async () => {
    flags.parityEnabled = false
    const closed = await openHome()
    expect(closed.text()).not.toContain('Rejoindre un réseau')
    expect(networkApi.getPage).not.toHaveBeenCalled()
    closed.unmount()

    flags.parityEnabled = true
    useAuthStore().user = user('NONE', [])
    vi.mocked(deliveryApi.list).mockResolvedValue({ items: [], total: 0, pageSize: 10 })
    vi.mocked(networkApi.getPage).mockResolvedValue({ items: [], total: 0, pageSize: 10 })
    expect((await openHome()).text()).not.toContain('Rejoindre un réseau')
  })
})
