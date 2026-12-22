import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'
import { axiosError, network } from '@/modules/network/__tests__/fixtures'
import { networkApi } from '@/modules/network/services/network.api'
import type { NetworkPageDto } from '@/modules/network/types/NetworkResponseDto'
import CopyDelivery from '../components/CopyDelivery.vue'
import { deliveryApi } from '../services/delivery.api'
import { productApi } from '../services/product.api'
import type { DeliveryDetailDto, DeliveryPageDto, ProductDto } from '../types'
import PageProductImport from '../views/PageProductImport.vue'

vi.mock('@/modules/network/services/network.api', () => ({
  networkApi: { getOne: vi.fn(), getManaged: vi.fn() },
}))
vi.mock('../services/delivery.api', () => ({
  deliveryApi: { get: vi.fn(), list: vi.fn(), copy: vi.fn() },
}))
vi.mock('../services/product.api', () => ({ productApi: { import: vi.fn() } }))

const delivery = (id: number, extra: Partial<DeliveryDetailDto> = {}) =>
  ({
    id,
    networkId: 2,
    name: `Commande ${id}`,
    state: 'OPEN',
    producer: { id: 1, firstName: 'Ana', lastName: 'Martin' },
    products: [],
    ...extra,
  }) as unknown as DeliveryDetailDto
const products = [21, 22, 23].map(
  (id) => ({ id, name: `Produit ${id}`, priceCents: 250, unit: 'kg' }) as ProductDto,
)
const PRODUCER = user('NONE', [{ networkId: 2, roles: ['PRODUCER'] }])

let mounted: VueWrapper | undefined
async function open(what: 'copy' | 'import', who: AuthMeDto = user('NATIONAL_ADMIN')) {
  useAuthStore().user = who
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/commandes/:id/importer', component: PageProductImport },
      { path: '/:p(.*)', component: { template: '<p/>' } },
    ],
  })
  await router.push('/commandes/5/importer')
  const global = { plugins: [router] }
  const wrapper: VueWrapper =
    what === 'copy'
      ? mount(CopyDelivery, {
          global,
          attachTo: document.body,
          props: { deliveryId: 5, network: network(2) },
        })
      : mount(PageProductImport, { global, attachTo: document.body })
  mounted = wrapper
  await flushPromises()
  const click = async (text: string) => {
    await wrapper
      .findAll('button')
      .find((b) => b.text() === text)!
      .trigger('click')
    await flushPromises()
  }
  return { wrapper, router, click }
}

beforeEach(() => {
  vi.resetAllMocks()
  setActivePinia(createPinia())
  vi.mocked(networkApi.getOne).mockResolvedValue(network(2))
  // Two pages of networks; the network of the page is one of them.
  vi.mocked(networkApi.getManaged).mockImplementation((page) =>
    Promise.resolve({ items: [network(page + 1)], total: 2 } as NetworkPageDto),
  )
  vi.mocked(deliveryApi.get).mockImplementation((id) =>
    Promise.resolve(id === 5 ? delivery(5) : delivery(id, { products })),
  )
  vi.mocked(deliveryApi.list).mockResolvedValue({
    items: [delivery(5), delivery(4, { state: 'TERMINATED' })],
    total: 12,
    pageSize: 10,
  } as DeliveryPageDto)
})
afterEach(() => mounted?.unmount())

describe('CopyDelivery (G5, P2)', () => {
  it('copies in the same network with one click, then opens the copy', async () => {
    vi.mocked(deliveryApi.copy).mockResolvedValue(delivery(9))
    const { wrapper, router } = await open('copy')
    const button = wrapper.findAll('button').find((b) => b.text() === 'Créer la copie')!
    // A double click makes one copy only.
    void button.trigger('click')
    void button.trigger('click')
    await flushPromises()
    expect(networkApi.getManaged).not.toHaveBeenCalled()
    expect(deliveryApi.copy).toHaveBeenCalledExactlyOnceWith(2, 5)
    expect(router.currentRoute.value.path).toBe('/commandes/9')
  })

  it('says that the copy exists when its page does not open', async () => {
    vi.mocked(deliveryApi.copy).mockResolvedValue(delivery(9))
    const { wrapper, click, router } = await open('copy')
    vi.spyOn(router, 'push').mockRejectedValue(new Error('chunk'))
    await click('Créer la copie')
    expect(wrapper.find('[role=alert]').text()).toContain('La copie est créée')
  })

  it('reads every page of the managed networks on demand, and copies in the chosen one', async () => {
    vi.mocked(deliveryApi.copy).mockRejectedValue(axiosError(404))
    const { wrapper, click } = await open('copy')
    await click('Voir mes autres réseaux')
    const options = wrapper.findAll('option')
    expect(options).toHaveLength(2)
    expect(document.activeElement).toBe(wrapper.find('select').element)
    await options[1]!.setValue()
    await click('Créer la copie')
    expect(deliveryApi.copy).toHaveBeenCalledWith(3, 5)
    expect(wrapper.find('[role=alert]').text()).toContain("n'est plus accessible")
  })
})

describe('PageProductImport (G6)', () => {
  it('imports the ticked products in the order of the source, then goes back to the products', async () => {
    const { wrapper, click, router } = await open('import')
    // Every state, archives included; not the delivery itself.
    expect(vi.mocked(deliveryApi.list).mock.calls[0]).toEqual([
      2,
      ['PREPARATION', 'OPEN', 'ADMINS', 'FROZEN', 'TERMINATED'],
      1,
      false,
    ])
    expect(wrapper.findAll('.orders li')).toHaveLength(1)
    await click('Voir les produits')
    expect(document.activeElement?.textContent).toContain('Commande 4')
    const boxes = wrapper.findAll<HTMLInputElement>('input[type=checkbox]')
    expect(boxes.every((b) => b.element.checked)).toBe(true)
    await boxes[0]!.setValue(false)
    await boxes[1]!.setValue(false)
    await boxes[0]!.setValue(true)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(productApi.import).toHaveBeenCalledExactlyOnceWith(5, [21, 23])
    expect(router.currentRoute.value.path).toBe('/commandes/5/produits')
  })

  it('does not invite to import again when only the products page fails to open', async () => {
    const { wrapper, click, router } = await open('import')
    await click('Voir les produits')
    vi.spyOn(router, 'push').mockRejectedValue(new Error('chunk'))
    // A double submit imports once.
    void wrapper.find('form').trigger('submit')
    void wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(productApi.import).toHaveBeenCalledOnce()
    expect(wrapper.find('[role=alert]').text()).toContain('Les produits sont importés')
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('says why an import is refused, next to its button', async () => {
    vi.mocked(productApi.import).mockRejectedValue(axiosError(400))
    const { wrapper, click } = await open('import')
    await click('Voir les produits')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('form [role=alert]').text()).toContain('500 produits au plus')
  })

  it('keeps the next page when products are opened meanwhile, and drops a late answer of the old network', async () => {
    const { wrapper, click } = await open('import')
    await click('Voir mes autres réseaux')
    let answer = (() => {}) as (found: DeliveryDetailDto) => void
    vi.mocked(deliveryApi.get).mockReturnValueOnce(new Promise((r) => (answer = r)))
    const next = wrapper.findAll('button').find((b) => b.text() === 'Suivant')!
    void next.trigger('click')
    await click('Voir les produits')
    expect(wrapper.text()).toContain('Page 2')
    await wrapper.findAll('option')[1]!.setValue()
    answer(delivery(4, { products }))
    await flushPromises()
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('asks for one product at least', async () => {
    const { wrapper, click } = await open('import')
    await click('Voir les produits')
    for (const box of wrapper.findAll('input[type=checkbox]')) await box.setValue(false)
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('[role=alert]').text()).toBe('Choisissez au moins un produit.')
    expect(productApi.import).not.toHaveBeenCalled()
  })

  it('shows a producer their own deliveries only, and the next page', async () => {
    const { click } = await open('import', PRODUCER)
    expect(vi.mocked(deliveryApi.list).mock.calls[0]![3]).toBe(true)
    await click('Suivant')
    expect(vi.mocked(deliveryApi.list).mock.calls[1]!.slice(2)).toEqual([2, true])
  })

  it('drops the products already shown when the network changes', async () => {
    const { wrapper, click } = await open('import')
    await click('Voir les produits')
    await click('Voir mes autres réseaux')
    await wrapper.findAll('option')[1]!.setValue()
    await flushPromises()
    expect(vi.mocked(deliveryApi.list).mock.lastCall![0]).toBe(3)
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('offers nothing for a frozen delivery, and sends away who cannot change it', async () => {
    vi.mocked(deliveryApi.get).mockResolvedValue(delivery(5, { state: 'FROZEN' }))
    const { wrapper } = await open('import')
    expect(wrapper.text()).toContain('ne se modifie plus')
    expect(deliveryApi.list).not.toHaveBeenCalled()
    mounted?.unmount()
    const { router } = await open('import', user('NONE', [{ networkId: 2, roles: ['BUYER'] }]))
    expect(router.currentRoute.value.path).toBe('/interdit')
  })
})
