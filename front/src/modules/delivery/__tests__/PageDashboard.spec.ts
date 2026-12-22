import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'
import { axiosError, network } from '@/modules/network/__tests__/fixtures'
import { candidacyAnswerApi } from '@/modules/network/services/candidacyAnswer.api'
import { networkApi } from '@/modules/network/services/network.api'
import type { PendingCandidacyDto } from '@/modules/network/types/PendingCandidacyDto'
import { deliveryApi } from '../services/delivery.api'
import type { DeliveryDto } from '../types'
import PageDashboard from '../views/PageDashboard.vue'

vi.mock('@/modules/network/services/network.api', () => ({ networkApi: { getManaged: vi.fn() } }))
vi.mock('@/modules/network/services/candidacyAnswer.api', () => ({
  candidacyAnswerApi: { pending: vi.fn() },
}))
vi.mock('../services/delivery.api', () => ({
  deliveryApi: { list: vi.fn(), create: vi.fn() },
}))

const delivery = (extra: Partial<DeliveryDto> = {}): DeliveryDto => ({
  id: 5,
  networkId: 2,
  name: 'Janvier 2027',
  state: 'OPEN',
  producer: { id: 7, firstName: 'Ana', lastName: 'Roy' },
  description: '',
  freezeDate: '2027-01-10',
  distributionDate: null,
  purchaseCount: 0,
  ...extra,
})
const deliveries = (...items: DeliveryDto[]) => ({ items, total: items.length, pageSize: 10 })
const networks = (...ids: number[]) => ({
  items: ids.map(network),
  total: ids.length,
  pageSize: 10,
})
const waiting = (...ids: number[]) => ids.map((networkId) => ({ networkId }) as PendingCandidacyDto)

async function open(who: AuthMeDto = user('NATIONAL_ADMIN')) {
  useAuthStore().user = who
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:p(.*)', component: { template: '<p/>' } }],
  })
  const wrapper = mount(PageDashboard, { global: { plugins: [router] } })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  setActivePinia(createPinia())
  vi.resetAllMocks()
  vi.mocked(candidacyAnswerApi.pending).mockResolvedValue([])
  vi.mocked(deliveryApi.list).mockResolvedValue(deliveries())
})

describe('PageDashboard', () => {
  it('shows each network with its running deliveries and its candidacies', async () => {
    vi.mocked(networkApi.getManaged).mockResolvedValue(networks(2, 3))
    vi.mocked(candidacyAnswerApi.pending).mockResolvedValue(waiting(2, 2, 9))
    vi.mocked(deliveryApi.list).mockImplementation(async (id) =>
      id === 2
        ? deliveries(delivery(), delivery({ id: 6, producer: null, purchaseCount: 3 }))
        : deliveries(),
    )
    const wrapper = await open()

    expect(deliveryApi.list).toHaveBeenCalledWith(2, ['PREPARATION', 'OPEN', 'ADMINS', 'FROZEN'])
    const [first, second] = wrapper.findAll('section')
    expect(first!.text()).toContain('2 candidatures en attente')
    const facts = first!.findAll('.facts').map((f) => f.findAll('li').map((l) => l.text()))
    expect(facts).toEqual([
      ['Commander avant le 10/01/2027', 'Producteur : Ana Roy', 'Sans achat'],
      ['Commander avant le 10/01/2027', 'Producteur : aucun'],
    ])
    expect(second!.text()).toContain('Aucune commande en cours.')
    expect(second!.text()).not.toContain('candidature')
    expect(wrapper.findAll('.jump a').map((a) => a.attributes('href'))).toEqual([
      '#reseau-2',
      '#reseau-3',
    ])
  })

  it('gives a producer the deliveries, without the management links', async () => {
    vi.mocked(networkApi.getManaged).mockResolvedValue(networks(2))
    const wrapper = await open(user('NONE', [{ networkId: 2, roles: ['PRODUCER'] }]))

    expect(candidacyAnswerApi.pending).not.toHaveBeenCalled()
    const links = wrapper.findAll('a').map((a) => a.attributes('href'))
    expect(links).toEqual(['/network/2', '/network/2/archives', '/network/2/annuaire'])
  })

  it('creates an empty delivery and opens it (G5, P2)', async () => {
    vi.mocked(networkApi.getManaged).mockResolvedValue(networks(2))
    const inactive = axiosError(409)
    Object.assign(inactive.response.data, { code: 'NETWORK_INACTIVE' })
    vi.mocked(deliveryApi.create).mockRejectedValueOnce(inactive).mockResolvedValue(delivery())
    const wrapper = await open()
    const push = vi.spyOn(wrapper.vm.$router, 'push')

    await wrapper.find('.create').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain('Ce réseau est inactif')
    expect(push).not.toHaveBeenCalled()

    await wrapper.find('.create').trigger('click')
    await flushPromises()
    expect(deliveryApi.create).toHaveBeenLastCalledWith(2)
    expect(push).toHaveBeenCalledWith('/commandes/5')
  })

  it('does not say that the creation failed when only the page does not open', async () => {
    vi.mocked(networkApi.getManaged).mockResolvedValue(networks(2))
    vi.mocked(deliveryApi.create).mockResolvedValue(delivery())
    const wrapper = await open()
    vi.spyOn(wrapper.vm.$router, 'push').mockRejectedValue(new Error('chunk'))
    const lists = vi.mocked(deliveryApi.list).mock.calls.length
    await wrapper.find('.create').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain('La commande est créée.')
    expect(deliveryApi.list).toHaveBeenCalledTimes(lists + 1)
  })

  it('creates an empty delivery and opens it (G5, P2)', async () => {
    vi.mocked(networkApi.getManaged).mockResolvedValue(networks(2))
    const inactive = axiosError(409)
    Object.assign(inactive.response.data, { code: 'NETWORK_INACTIVE' })
    vi.mocked(deliveryApi.create).mockRejectedValueOnce(inactive).mockResolvedValue(delivery())
    const wrapper = await open()
    const push = vi.spyOn(wrapper.vm.$router, 'push')

    await wrapper.find('.create').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain('Ce réseau est inactif')
    expect(push).not.toHaveBeenCalled()

    await wrapper.find('.create').trigger('click')
    await flushPromises()
    expect(deliveryApi.create).toHaveBeenLastCalledWith(2)
    expect(push).toHaveBeenCalledWith('/commandes/5')
  })

  it('does not say that the creation failed when only the page does not open', async () => {
    vi.mocked(networkApi.getManaged).mockResolvedValue(networks(2))
    vi.mocked(deliveryApi.create).mockResolvedValue(delivery())
    const wrapper = await open()
    vi.spyOn(wrapper.vm.$router, 'push').mockRejectedValue(new Error('chunk'))
    const lists = vi.mocked(deliveryApi.list).mock.calls.length
    await wrapper.find('.create').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain('La commande est créée.')
    expect(deliveryApi.list).toHaveBeenCalledTimes(lists + 1)
  })

  it('shows a producer their own deliveries only (P1)', async () => {
    vi.mocked(networkApi.getManaged).mockResolvedValue(networks(2, 3, 4))
    const mine = delivery({ name: 'La mienne', producer: { id: 1, firstName: 'A', lastName: 'M' } })
    vi.mocked(deliveryApi.list)
      .mockResolvedValueOnce(deliveries(delivery(), mine))
      .mockResolvedValueOnce(deliveries(delivery()))
      .mockResolvedValueOnce({ ...deliveries(delivery()), total: 12 })
    const producer = [2, 3, 4].map((networkId) => ({ networkId, roles: ['PRODUCER' as const] }))
    const wrapper = await open(user('NONE', producer))

    const [first, second, third] = wrapper.findAll('section')
    expect(first!.text()).toContain('La mienne')
    expect(first!.text()).not.toContain('Janvier 2027')
    expect(second!.text()).toContain("Vous n'avez aucune commande en cours.")
    // More deliveries exist than the page read: no claim about the others.
    expect(third!.text()).toMatch(/parmi les 1 plus\s+récentes, sur 12\. Aucune\./)
  })

  it('keeps the other networks when the deliveries of one fail', async () => {
    vi.mocked(networkApi.getManaged).mockResolvedValue(networks(2, 3))
    vi.mocked(deliveryApi.list).mockRejectedValueOnce(axiosError(500))
    const wrapper = await open()

    const [first, second] = wrapper.findAll('section')
    expect(first!.find('[role=alert]').text()).toContain('Impossible de charger les commandes')
    expect(second!.text()).toContain('Aucune commande en cours.')
    await first!.find('button').trigger('click')
    await flushPromises()
    expect(first!.text()).toContain('Aucune commande en cours.')
  })

  it('gives no count when the API cut the list of candidacies', async () => {
    vi.mocked(networkApi.getManaged).mockResolvedValue(networks(2))
    vi.mocked(candidacyAnswerApi.pending).mockResolvedValue(waiting(...Array(200).fill(2)))
    const wrapper = await open()

    expect(wrapper.find('section').text()).not.toContain('candidature')
    expect(wrapper.find('a[href="/candidatures"]').exists()).toBe(true)
  })

  it('goes to the next page', async () => {
    vi.mocked(networkApi.getManaged).mockResolvedValue({ ...networks(2), total: 11 })
    const wrapper = await open()
    await wrapper.find('nav[aria-label=Pagination] button:last-child').trigger('click')
    await flushPromises()

    expect(networkApi.getManaged).toHaveBeenLastCalledWith(2)
    expect(wrapper.text()).toContain('Page 2')

    // A failed page is the one asked again.
    vi.mocked(networkApi.getManaged).mockRejectedValueOnce(axiosError(500))
    await wrapper.find('nav[aria-label=Pagination] button').trigger('click')
    await flushPromises()
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Réessayer')!
      .trigger('click')
    await flushPromises()
    expect(networkApi.getManaged).toHaveBeenLastCalledWith(1)
    expect(wrapper.text()).toContain('Page 1')
  })

  it('says when the networks could not be read', async () => {
    vi.mocked(networkApi.getManaged).mockRejectedValue(axiosError(500))
    const wrapper = await open()

    expect(wrapper.find('[role=alert]').text()).toContain('Impossible de charger vos réseaux')
    expect(wrapper.text()).not.toContain('Vous ne gérez aucun réseau')
  })
})
