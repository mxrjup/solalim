import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import { axiosError } from '@/modules/network/__tests__/fixtures'
import type { PurchaseGridDto } from '../purchase'
import { deliveryApi } from '../services/delivery.api'
import { purchaseApi } from '../services/purchase.api'
import type { DeliveryDetailDto, DeliveryState, ProductDto } from '../types'
import PageMembersPurchases from '../views/PageMembersPurchases.vue'

vi.mock('vue-router', () => ({ useRoute: () => ({ params: { id: '5' } }) }))
vi.mock('../services/delivery.api', () => ({ deliveryApi: { get: vi.fn() } }))
vi.mock('../services/purchase.api', () => ({ purchaseApi: { grid: vi.fn(), saveFor: vi.fn() } }))

enableAutoUnmount(afterEach)

const product = (id: number, name: string, extra: Partial<ProductDto> = {}): ProductDto => ({
  id,
  name,
  priceCents: 250,
  unit: 'kg',
  packageQuantity: null,
  quota: null,
  quantum: '0.500',
  unitWeight: null,
  description: '',
  imageUrl: null,
  position: id,
  remaining: null,
  ...extra,
})
const ana = { id: 7, firstName: 'Ana', lastName: 'Roy', subgroupId: null }
const zoe = { id: 8, firstName: 'Zoé', lastName: 'Verger', subgroupId: null }
const grid = (quantities: PurchaseGridDto['quantities']): PurchaseGridDto => ({
  users: [ana, zoe],
  products: [product(1, 'Pommes', { quota: '5.000', remaining: '2.500' }), product(2, 'Miel')],
  quantities,
})
const FIRST = [
  { userId: 7, productId: 1, quantity: '1.500' },
  { userId: 8, productId: 1, quantity: '1.000' },
  { userId: 8, productId: 2, quantity: '2.000' },
]

async function open(state: DeliveryState = 'ADMINS') {
  vi.mocked(deliveryApi.get).mockResolvedValue({
    id: 5,
    networkId: 2,
    name: 'Janvier',
    state,
  } as DeliveryDetailDto)
  const wrapper = mount(PageMembersPurchases, {
    attachTo: document.body,
    global: { stubs: { RouterLink: RouterLinkStub } },
  })
  await flushPromises()
  return wrapper
}

describe('PageMembersPurchases', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    setActivePinia(createPinia())
    useAuthStore().user = user('NONE', [{ networkId: 2, roles: ['REFERENT'] }])
    vi.mocked(purchaseApi.grid).mockResolvedValue(grid(FIRST))
  })

  it('shows the quantities, the amounts and the totals', async () => {
    const wrapper = await open()
    const rows = wrapper.findAll('tbody tr').map((r) => r.findAll('th, td').map((c) => c.text()))
    expect(rows).toEqual([
      ['Ana Roy', '1,5', '', '3,75 €', 'Modifier'],
      ['Zoé Verger', '1', '2', '7,50 €', 'Modifier'],
    ])
    expect(wrapper.findAll('tfoot th, tfoot td').map((c) => c.text())).toEqual([
      'Total',
      '2,5',
      '2',
      '11,25 €',
      '',
    ])
  })

  it('changes the purchases of one member, then reads the table again', async () => {
    const wrapper = await open()
    await wrapper.find('#modifier-8').trigger('click')
    await flushPromises()
    expect(document.activeElement?.textContent).toContain('Achats de Zoé Verger')
    expect((wrapper.find('#quantite-1').element as HTMLInputElement).value).toBe('1')
    vi.mocked(purchaseApi.saveFor).mockResolvedValue([
      { productId: 1, quantity: '3.500', adjusted: true },
    ])
    vi.mocked(purchaseApi.grid).mockResolvedValue(
      grid([FIRST[0]!, { userId: 8, productId: 1, quantity: '3.500' }]),
    )
    await wrapper.find('#quantite-1').setValue('4')
    await wrapper.find('#quantite-2').setValue('')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(purchaseApi.saveFor).toHaveBeenCalledExactlyOnceWith(5, 8, [
      { productId: 1, quantity: '4' },
      { productId: 2, quantity: '0' },
    ])
    expect(wrapper.find('.done').text()).toContain(
      'Zoé Verger : Achats enregistrés, mais il ne reste pas assez de : Pommes (3,5)',
    )
    expect((wrapper.find('#quantite-1').element as HTMLInputElement).value).toBe('3,5')
    expect(wrapper.findAll('tbody tr')[1]!.text()).toContain('8,75 €')

    // Another member: another form, with their own quantities.
    await wrapper.find('#modifier-7').trigger('click')
    await flushPromises()
    expect((wrapper.find('#quantite-1').element as HTMLInputElement).value).toBe('1,5')
    await wrapper.find('.close').trigger('click')
    await flushPromises()
    expect(wrapper.find('form').exists()).toBe(false)
    expect(document.activeElement?.id).toBe('modifier-7')
  })

  it('stays right when the table cannot be read again', async () => {
    const wrapper = await open()
    await wrapper.find('#modifier-7').trigger('click')
    vi.mocked(purchaseApi.saveFor).mockResolvedValue([
      { productId: 1, quantity: '2.500', adjusted: false },
    ])
    vi.mocked(purchaseApi.grid).mockRejectedValue(axiosError(500))
    await wrapper.find('#quantite-1').setValue('2,5')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.findAll('tbody tr')[0]!.text()).toContain('6,25 €')
    expect(wrapper.find('#aide-1').text()).toContain('Quantité maximale : 4.')
  })

  it('leaves the form of someone who goes out of the table', async () => {
    const wrapper = await open()
    await wrapper.find('#modifier-7').trigger('click')
    vi.mocked(purchaseApi.saveFor).mockResolvedValue([])
    vi.mocked(purchaseApi.grid).mockResolvedValue({ ...grid(FIRST.slice(1)), users: [zoe] })
    await wrapper.find('#quantite-1').setValue('')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('.done').text()).toBe('Ana Roy : Achats annulés.')
    expect(document.activeElement?.tagName).toBe('H1')
  })

  it('keeps the result on screen when the last buyer goes out', async () => {
    vi.mocked(purchaseApi.grid).mockResolvedValue({ ...grid(FIRST.slice(0, 1)), users: [ana] })
    const wrapper = await open()
    const status = wrapper.find('.done').element
    await wrapper.find('#modifier-7').trigger('click')
    vi.mocked(purchaseApi.saveFor).mockResolvedValue([])
    vi.mocked(purchaseApi.grid).mockResolvedValue({ ...grid([]), users: [] })
    await wrapper.find('#quantite-1').setValue('')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('Aucun acheteur.')
    expect(wrapper.find('.done').text()).toBe('Ana Roy : Achats annulés.')
    // The same element: a screen reader reads its new text.
    expect(wrapper.find('.done').element).toBe(status)
  })

  it.each([
    ['REFERENT', '/commandes/5'],
    ['REGULATOR', '/mes-commandes'],
  ] as const)('gives a %s a way back they may open', async (role, to) => {
    useAuthStore().user = user('NONE', [{ networkId: 2, roles: [role] }])
    const wrapper = await open()
    expect(wrapper.findComponent(RouterLinkStub).props('to')).toBe(to)
  })

  it.each(['FROZEN', 'TERMINATED'] as const)('is read only once the delivery is %s', async (s) => {
    const wrapper = await open(s)
    expect(wrapper.text()).toContain('ses achats ne changent plus')
    expect(wrapper.find('#modifier-7').exists()).toBe(false)
  })

  it.each([
    [403, 'réservée'],
    [404, "n'existe pas"],
  ])('explains a %i, without a useless « Réessayer »', async (code, text) => {
    vi.mocked(purchaseApi.grid).mockRejectedValue(axiosError(code))
    const wrapper = await open()
    expect(wrapper.find('[role=alert]').text()).toContain(text)
    expect(wrapper.text()).not.toContain('Réessayer')
  })
})
