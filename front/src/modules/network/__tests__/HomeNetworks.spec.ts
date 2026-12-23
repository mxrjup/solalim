import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import { deliveryApi } from '@/modules/delivery/services/delivery.api'
import { pageApi } from '@/modules/page/services/page.api'
import PageHome from '@/views/PageHome.vue'
import { networkApi } from '../services/network.api'
import { axiosError, network } from './fixtures'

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
  vi.mocked(pageApi.get).mockRejectedValue(axiosError(404))
})

const open = (total: number) => ({ items: [], total, pageSize: 10 })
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

describe('Logged-in home page (C1)', () => {
  it('shows my networks with their open deliveries, then only the networks I have not joined', async () => {
    useAuthStore().user = user('NONE', [
      { networkId: 1, roles: ['BUYER'] },
      { networkId: 2, roles: ['REFERENT'] },
      { networkId: 3, roles: ['CANDIDATE'] },
      { networkId: 4, roles: ['BUYER'] },
    ])
    vi.mocked(deliveryApi.list).mockImplementation((id) =>
      id === 4 ? Promise.reject(axiosError(404)) : Promise.resolve(open(id === 1 ? 2 : 0)),
    )
    vi.mocked(networkApi.getPage).mockResolvedValue({
      items: [network(1), network(9)],
      total: 2,
      pageSize: 10,
    })
    const wrapper = await openHome()

    const [mine, others] = wrapper.findAll('section')
    const rows = mine!.findAll('li').map((li) => li.text())
    expect(rows[0]).toContain('2 commandes ouvertes')
    expect(rows[1]).toContain('Aucune commande ouverte')
    expect(rows[2]).toContain('Candidature en attente')
    expect(rows[3]).toContain('Ce réseau est masqué ou inactif.')
    // A candidate reads no delivery.
    expect(vi.mocked(deliveryApi.list).mock.calls).toEqual([
      [1, ['OPEN']],
      [2, ['OPEN']],
      [4, ['OPEN']],
    ])
    expect(others!.text()).toContain('Réseau 9')
    expect(others!.text()).not.toContain('Réseau 1')
    // The text for visitors is neither shown nor read.
    expect(wrapper.text()).not.toContain('Bienvenue')
    expect(pageApi.get).not.toHaveBeenCalled()

    // The session ends while the page is open: the edited text comes back.
    vi.mocked(pageApi.get).mockResolvedValue({
      slug: 'accueil',
      title: 'Texte du CIVAM',
      body: '',
      updatedAt: '2026-12-22T00:00:00Z',
    })
    useAuthStore().user = null
    await flushPromises()
    expect(wrapper.find('h2').text()).toBe('Texte du CIVAM')
  })

  it('says which networks are hidden or inactive', async () => {
    useAuthStore().user = user('NATIONAL_ADMIN')
    vi.mocked(networkApi.getPage).mockResolvedValue({
      items: [network(7), { ...network(8), visible: false }, { ...network(9), active: false }],
      total: 3,
      pageSize: 10,
    })
    const rows = (await openHome()).findAll('section')[1]!.findAll('li')
    expect(rows.map((li) => li.find('strong').exists() && li.find('strong').text())).toEqual([
      false,
      'Réseau masqué',
      'Réseau inactif',
    ])
  })

  it('offers no order page to someone who is only a candidate', async () => {
    useAuthStore().user = user('NONE', [{ networkId: 3, roles: ['CANDIDATE'] }])
    vi.mocked(networkApi.getPage).mockResolvedValue({ items: [], total: 0, pageSize: 10 })
    expect((await openHome()).text()).not.toContain('Voir les commandes en cours')
  })

  it('retries the page that failed, and keeps the focus', async () => {
    useAuthStore().user = user('NONE', [])
    vi.mocked(networkApi.getPage)
      .mockResolvedValueOnce({ items: [network(9)], total: 12, pageSize: 10 })
      .mockRejectedValueOnce(axiosError(500))
      .mockResolvedValueOnce({ items: [network(8)], total: 12, pageSize: 10 })
    const wrapper = await openHome()
    expect(wrapper.text()).toContain("Vous n'êtes membre d'aucun réseau.")

    const button = (name: string) => wrapper.findAll('button').find((b) => b.text() === name)!
    await button('Suivant').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').exists()).toBe(true)
    await button('Réessayer').trigger('click')
    expect(document.activeElement?.id).toBe('autres-reseaux')
    await flushPromises()
    expect(networkApi.getPage).toHaveBeenLastCalledWith(2)
    expect(wrapper.find('nav [aria-live=polite]').text()).toBe('Page 2')
    expect(wrapper.text()).toContain('Réseau 8')
  })

  it.each([
    [true, false],
    [false, true],
  ])('keeps the text (parity %s, logged in %s)', async (parity, logged) => {
    flags.parityEnabled = parity
    if (logged) useAuthStore().user = user('NONE', [{ networkId: 1, roles: ['BUYER'] }])
    vi.mocked(networkApi.getPage).mockResolvedValue(open(0))
    const wrapper = await openHome()
    expect(wrapper.find('h2').text()).toBe('Bienvenue !')
    expect(wrapper.find('.waiting').exists()).toBe(false)
    // Only a visitor with the parity flag reads the list (the networks to join, V1).
    expect(networkApi.getPage).toHaveBeenCalledTimes(parity && !logged ? 1 : 0)
  })
})
