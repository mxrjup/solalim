import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import type { AuthMeDto, MembershipRole } from '@/modules/auth/types/AuthMeDto'
import { axiosError, network } from '@/modules/network/__tests__/fixtures'
import { networkApi } from '@/modules/network/services/network.api'
import { deliveryApi } from '../services/delivery.api'
import type { DeliveryDto } from '../types'
import PageArchives from '../views/PageArchives.vue'

vi.mock('@/modules/network/services/network.api', () => ({ networkApi: { getOne: vi.fn() } }))
vi.mock('../services/delivery.api', () => ({
  deliveryApi: { list: vi.fn(), removeEmpty: vi.fn() },
}))

const delivery = (id: number, producerId: number): DeliveryDto => ({
  id,
  networkId: 2,
  name: `Commande ${id}`,
  state: 'TERMINATED',
  producer: { id: producerId, firstName: 'Ana', lastName: 'Roy' },
  description: '',
  freezeDate: null,
  distributionDate: '2027-01-15',
  purchaseCount: 0,
})
const pageOf = (total: number, ...items: DeliveryDto[]) => ({ items, total, pageSize: 10 })
const member = (...roles: MembershipRole[]) => user('NONE', [{ networkId: 2, roles }])

async function open(who: AuthMeDto = user('NATIONAL_ADMIN')) {
  useAuthStore().user = who
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/network/:id/archives', component: PageArchives },
      { path: '/:p(.*)', component: { template: '<p/>' } },
    ],
  })
  await router.push('/network/2/archives')
  const wrapper = mount(PageArchives, { global: { plugins: [router] }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

enableAutoUnmount(afterEach)
beforeEach(() => {
  setActivePinia(createPinia())
  vi.resetAllMocks()
  // jsdom has no <dialog> methods.
  HTMLDialogElement.prototype.showModal = vi.fn()
  HTMLDialogElement.prototype.close = vi.fn()
  vi.mocked(networkApi.getOne).mockResolvedValue(network(2))
  vi.mocked(deliveryApi.list).mockResolvedValue(pageOf(2, delivery(5, 1), delivery(6, 9)))
})

describe('PageArchives', () => {
  it('lists the finished deliveries, page by page', async () => {
    vi.mocked(deliveryApi.list).mockResolvedValue(pageOf(12, delivery(5, 1)))
    const wrapper = await open()
    expect(deliveryApi.list).toHaveBeenCalledWith(2, ['TERMINATED'], 1)
    expect(wrapper.text()).toContain('12 commandes dans les archives.')
    expect(wrapper.find('.facts').text()).toContain('Distribution le 15/01/2027')
    const next = wrapper.findAll('button').find((b) => b.text() === 'Suivant')!
    await next.trigger('click')
    await flushPromises()
    expect(deliveryApi.list).toHaveBeenLastCalledWith(2, ['TERMINATED'], 2)
  })

  it('goes back to the first page when the asked one is empty', async () => {
    vi.mocked(deliveryApi.list)
      .mockResolvedValueOnce(pageOf(11, delivery(5, 1)))
      .mockResolvedValueOnce(pageOf(10))
      .mockResolvedValueOnce(pageOf(10, delivery(6, 1)))
    const wrapper = await open(member('REFERENT'))
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Suivant')!
      .trigger('click')
    await flushPromises()
    expect(deliveryApi.list).toHaveBeenLastCalledWith(2, ['TERMINATED'], 1)
    expect(wrapper.find('.orders a').attributes('href')).toBe('/commandes/6')
  })

  it('deletes the empty ones after a confirmation, then loads the list again', async () => {
    vi.mocked(deliveryApi.removeEmpty).mockResolvedValue({ deleted: 2 })
    const wrapper = await open()
    await wrapper.find('.delete').trigger('click')
    expect(deliveryApi.removeEmpty).not.toHaveBeenCalled()
    expect(wrapper.find('#confirm-text').text()).toContain('de ce réseau')

    vi.mocked(deliveryApi.list).mockResolvedValue(pageOf(0))
    await wrapper.findAll('dialog button')[1]!.trigger('click')
    await flushPromises()
    expect(deliveryApi.removeEmpty).toHaveBeenCalledWith(2)
    expect(wrapper.find('.done').text()).toBe('2 commandes supprimées.')
    expect(wrapper.text()).toContain('Aucune commande terminée.')
  })

  it('lets a producer open and delete their own deliveries only (P8)', async () => {
    const wrapper = await open(member('PRODUCER'))
    const links = wrapper.findAll('.orders a').map((a) => a.attributes('href'))
    expect(links).toEqual(['/commandes/5'])
    expect(wrapper.find('#confirm-text').text()).toContain('vos commandes')
  })

  it('offers no deletion to a buyer', async () => {
    const wrapper = await open(member('BUYER'))
    expect(wrapper.find('.delete').exists()).toBe(false)
    expect(wrapper.find('.orders a').exists()).toBe(false)
  })

  it('says why the deletion or the list failed', async () => {
    vi.mocked(deliveryApi.removeEmpty).mockRejectedValue(axiosError(500))
    const wrapper = await open()
    await wrapper.findAll('dialog button')[1]!.trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain("n'ont pas pu être supprimées")

    vi.mocked(deliveryApi.list).mockRejectedValue(axiosError(500))
    expect((await open()).find('[role=alert]').text()).toContain('Impossible de charger')
  })
})
