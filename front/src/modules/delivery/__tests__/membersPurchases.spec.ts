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

const { leaveRoute } = vi.hoisted(() => ({ leaveRoute: vi.fn() }))
vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: '5' } }),
  onBeforeRouteLeave: leaveRoute,
}))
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
    // jsdom has no <dialog> methods. The browser sends « close » after close().
    HTMLDialogElement.prototype.showModal = vi.fn()
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.dispatchEvent(new Event('close'))
    })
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

  it('asks before losing what is typed, then goes on or stays', async () => {
    const wrapper = await open()
    const { showModal } = HTMLDialogElement.prototype
    await wrapper.find('#modifier-7').trigger('click')
    await flushPromises()
    await wrapper.find('#quantite-1').setValue('4')

    // Stay: what is typed is kept, the focus goes back to the button.
    for (const button of ['#fermer-achats', '#modifier-8']) {
      await wrapper.find(button).trigger('click')
      await wrapper.findAll('dialog button')[0]!.trigger('click')
      expect((wrapper.find('#quantite-1').element as HTMLInputElement).value).toBe('4')
      expect(`#${document.activeElement?.id}`).toBe(button)
    }
    expect(showModal).toHaveBeenCalledTimes(2)

    // Another member.
    await wrapper.find('#modifier-8').trigger('click')
    await wrapper.findAll('dialog button')[1]!.trigger('click')
    await flushPromises()
    expect(document.activeElement?.textContent).toContain('Achats de Zoé Verger')

    // Close.
    await wrapper.find('#quantite-1').setValue('abc')
    await wrapper.find('#fermer-achats').trigger('click')
    await wrapper.findAll('dialog button')[1]!.trigger('click')
    await flushPromises()
    expect(wrapper.find('form').exists()).toBe(false)
    expect(document.activeElement?.id).toBe('modifier-8')
    expect(showModal).toHaveBeenCalledTimes(4)
  })

  it('asks before the page is left with something typed (#438)', async () => {
    const wrapper = await open()
    await wrapper.find('#modifier-7').trigger('click')
    await flushPromises()
    const leave = leaveRoute.mock.lastCall![0] as () => Promise<boolean>
    expect(await leave()).toBe(true)
    await wrapper.find('#quantite-1').setValue('4')
    const stay = leave()
    await flushPromises()
    await wrapper.findAll('dialog button')[0]!.trigger('click')
    expect(await stay).toBe(false)
    const go = leave()
    await flushPromises()
    await wrapper.findAll('dialog button')[1]!.trigger('click')
    expect(await go).toBe(true)
  })

  it('shows the quantities of now, not those read with the page (#439)', async () => {
    const wrapper = await open()
    vi.mocked(purchaseApi.grid).mockResolvedValue(
      grid([FIRST[0]!, { userId: 8, productId: 1, quantity: '4.000' }]),
    )
    await wrapper.find('#modifier-8').trigger('click')
    await flushPromises()
    expect((wrapper.find('#quantite-1').element as HTMLInputElement).value).toBe('4')
    expect(wrapper.findAll('tbody tr')[1]!.text()).toContain('10,00 €')
  })

  it('takes the old form away while the quantities of another member are read', async () => {
    const wrapper = await open()
    await wrapper.find('#modifier-7').trigger('click')
    await flushPromises()
    vi.mocked(purchaseApi.grid).mockReturnValue(new Promise(() => {}))
    await wrapper.find('#modifier-8').trigger('click')
    await flushPromises()
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('.done').text()).toBe('Lecture des achats actuels...')
  })

  it('opens no form when the quantities cannot be read, or when the person is gone', async () => {
    const wrapper = await open()
    vi.mocked(purchaseApi.grid)
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValue({ ...grid(FIRST.slice(1)), users: [zoe] })
    await wrapper.find('#modifier-7').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain('Impossible de lire les achats actuels.')
    expect(wrapper.find('form').exists()).toBe(false)
    await wrapper.find('#modifier-7').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').exists()).toBe(false)
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('.done').text()).toContain("n'est plus dans le tableau")
  })

  it('does not ask when nothing changed', async () => {
    const wrapper = await open()
    await wrapper.find('#modifier-7').trigger('click')
    await flushPromises()
    // The same quantity, written another way.
    await wrapper.find('#quantite-1').setValue('1,50')
    await wrapper.find('#modifier-8').trigger('click')
    await flushPromises()
    await wrapper.find('#fermer-achats').trigger('click')
    await flushPromises()
    expect(HTMLDialogElement.prototype.showModal).not.toHaveBeenCalled()
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('ignores « Modifier » of the open member during a save', async () => {
    const wrapper = await open()
    await wrapper.find('#modifier-7').trigger('click')
    await flushPromises()
    vi.mocked(purchaseApi.saveFor).mockReturnValue(new Promise(() => {}))
    await wrapper.find('#quantite-1').setValue('4')
    await wrapper.find('form').trigger('submit')
    const button = wrapper.find('#modifier-7')
    ;(button.element as HTMLElement).focus()
    await button.trigger('click')
    await flushPromises()
    expect(document.activeElement?.id).toBe('modifier-7')
  })

  it('stays right when the table cannot be read again', async () => {
    const wrapper = await open()
    await wrapper.find('#modifier-7').trigger('click')
    await flushPromises()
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
    await flushPromises()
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
    await flushPromises()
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
