import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import type { MembershipRole } from '@/modules/auth/types/AuthMeDto'
import { messageApi } from '@/modules/message/services/message.api'
import type { MessageDto } from '@/modules/message/types'
import { axiosError } from '@/modules/network/__tests__/fixtures'
import { available, countdown, toThousandths, totalCents, type MyPurchaseDto } from '../purchase'
import { deliveryApi } from '../services/delivery.api'
import { purchaseApi } from '../services/purchase.api'
import type { DeliveryDetailDto, DeliveryState, ProductDto } from '../types'
import PageMyOrders from '../views/PageMyOrders.vue'
import PagePurchase from '../views/PagePurchase.vue'

const { leaveRoute } = vi.hoisted(() => ({ leaveRoute: vi.fn() }))
vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: '5' } }),
  onBeforeRouteLeave: leaveRoute,
}))
vi.mock('@/modules/message/services/message.api', () => ({ messageApi: { list: vi.fn() } }))
vi.mock('../services/delivery.api', () => ({ deliveryApi: { get: vi.fn(), list: vi.fn() } }))
vi.mock('../services/purchase.api', () => ({ purchaseApi: { mine: vi.fn(), saveMine: vi.fn() } }))

enableAutoUnmount(afterEach)

const product = (id: number, extra: Partial<ProductDto> = {}): ProductDto => ({
  id,
  name: `Produit ${id}`,
  priceCents: 250,
  unit: 'kg',
  packageQuantity: null,
  quota: null,
  quantum: '1.000',
  unitWeight: null,
  description: '',
  imageUrl: null,
  position: id,
  remaining: null,
  ...extra,
})
const delivery = (products: ProductDto[], state: DeliveryState = 'OPEN'): DeliveryDetailDto => ({
  id: 5,
  networkId: 2,
  name: 'Janvier 2027',
  state,
  producer: null,
  description: '',
  freezeDate: '2027-01-10',
  distributionDate: null,
  purchaseCount: 1,
  products,
})
const bought = (productId: number, quantity: string, adjusted = false): MyPurchaseDto => ({
  productId,
  quantity,
  adjusted,
})
const global = { stubs: { RouterLink: RouterLinkStub } }

beforeEach(() => {
  vi.resetAllMocks()
  setActivePinia(createPinia())
})

const as = (...roles: MembershipRole[]) =>
  (useAuthStore().user = user('NONE', [{ networkId: 2, roles }]))

describe('purchase helpers', () => {
  it('reads quantities as whole thousandths, without float errors', () => {
    expect([toThousandths('0,3'), toThousandths('2.500'), toThousandths(' 1 ')]).toEqual([
      300, 2500, 1000,
    ])
    expect(['-1', '1,2345', 'abc', ''].map(toThousandths)).toEqual([null, null, null, null])
    expect(toThousandths('0.3')! % toThousandths('0.1')!).toBe(0)
  })

  it('gives what is left plus what I already have, rounded to the quantum', () => {
    expect(available(product(1), '3.000')).toBeNull()
    expect(available(product(1, { remaining: '1.200', quantum: '0.500' }), '1.000')).toBe(2000)
  })

  it('adds the lines, each rounded to the cent', () => {
    const d = delivery([product(1, { priceCents: 333 }), product(2)])
    expect(totalCents(d, [bought(1, '0.500'), bought(2, '2.000'), bought(99, '1.000')])).toBe(667)
  })

  it('counts the days in Paris, the day of the freeze included', () => {
    // 23:30 UTC on the 8th is already the 9th in Paris.
    const now = new Date('2027-01-08T23:30:00Z')
    expect(countdown('2027-01-12', now)).toBe('encore 3 jours')
    expect(countdown('2027-01-10', now)).toBe('encore 1 jour')
    expect(countdown('2027-01-09', now)).toBe('dernier jour')
    expect(countdown('2027-01-08', now)).toBe('')
    // Across the change of hour.
    expect(countdown('2027-03-29', new Date('2027-03-27T12:00:00Z'))).toBe('encore 2 jours')
  })
})

describe('PagePurchase', () => {
  async function open(d: DeliveryDetailDto, mine: MyPurchaseDto[] = []) {
    vi.mocked(deliveryApi.get).mockResolvedValue(d)
    vi.mocked(purchaseApi.mine).mockResolvedValue(mine)
    const wrapper = mount(PagePurchase, { global, attachTo: document.body })
    await flushPromises()
    return wrapper
  }

  it('sends only what changed, and an erased quantity as 0', async () => {
    as('BUYER')
    vi.mocked(purchaseApi.saveMine).mockResolvedValue([bought(1, '1.000'), bought(3, '2.500')])
    const wrapper = await open(
      delivery([product(1), product(2), product(3, { quantum: '0.500' })]),
      [bought(1, '1.000'), bought(2, '4.000')],
    )
    expect((wrapper.find('#quantite-2').element as HTMLInputElement).value).toBe('4')
    await wrapper.find('#quantite-2').setValue('')
    await wrapper.find('#quantite-3').setValue('2,5')
    expect(wrapper.find('.total').text()).toBe('Total : 8,75 €')
    void wrapper.find('form').trigger('submit')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(purchaseApi.saveMine).toHaveBeenCalledExactlyOnceWith(5, [
      { productId: 2, quantity: '0' },
      { productId: 3, quantity: '2,5' },
    ])
    expect(wrapper.find('.done').text()).toBe('Achats enregistrés.')

    await wrapper.find('form').trigger('submit')
    expect(purchaseApi.saveMine).toHaveBeenCalledOnce()
    expect(wrapper.find('.done').text()).toBe('Aucun changement à enregistrer.')
  })

  it('asks before the page is left or reloaded with something typed (#438)', async () => {
    HTMLDialogElement.prototype.showModal = vi.fn()
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.dispatchEvent(new Event('close'))
    })
    as('BUYER')
    const wrapper = await open(delivery([product(1)]))
    const leave = leaveRoute.mock.lastCall![0] as () => boolean | Promise<boolean>
    const reload = () => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }
    expect(await leave()).toBe(true)
    expect(reload()).toBe(false)

    await wrapper.find('#quantite-1').setValue('2')
    expect(reload()).toBe(true)
    const stay = leave()
    await flushPromises()
    await wrapper.findAll('dialog button')[0]!.trigger('click')
    expect(await stay).toBe(false)
    const go = leave()
    await flushPromises()
    await wrapper.findAll('dialog button')[1]!.trigger('click')
    expect(await go).toBe(true)

    // Two « back » in a row: one question, the same answer.
    const both = [leave(), leave()]
    await flushPromises()
    await wrapper.findAll('dialog button')[1]!.trigger('click')
    expect(await Promise.all(both)).toEqual([true, true])

    // During a save, the page waits for its end: no question when it works.
    vi.mocked(HTMLDialogElement.prototype.showModal).mockClear()
    let end!: (saved: MyPurchaseDto[]) => void
    vi.mocked(purchaseApi.saveMine).mockReturnValue(new Promise((done) => (end = done)))
    await wrapper.find('form').trigger('submit')
    const waiting = leave()
    end([bought(1, '2.000')])
    expect(await waiting).toBe(true)
    expect(HTMLDialogElement.prototype.showModal).not.toHaveBeenCalled()
    await wrapper.find('#quantite-1').setValue('3')

    // Signed out meanwhile: nothing can be saved, no question.
    useAuthStore().user = null
    expect(await leave()).toBe(true)
    wrapper.unmount()
    expect(reload()).toBe(false)
  })

  it('says which quantity is kept when the quota is short', async () => {
    as('BUYER')
    vi.mocked(purchaseApi.saveMine).mockResolvedValue([
      bought(1, '2.000', true),
      bought(2, '0.000', true),
    ])
    const wrapper = await open(
      delivery([product(1, { quota: '9.000', remaining: '5.000' }), product(2)]),
    )
    expect(wrapper.text()).toContain('Quantité maximale : 5.')
    await wrapper.find('#quantite-1').setValue('5')
    await wrapper.find('#quantite-2').setValue('1')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('.done').text()).toContain('pas assez de : Produit 1 (2), Produit 2 (0)')
    expect((wrapper.find('#quantite-1').element as HTMLInputElement).value).toBe('2')
    expect((wrapper.find('#quantite-2').element as HTMLInputElement).value).toBe('')
  })

  it('refuses a wrong quantity next to its field, without a call', async () => {
    as('BUYER')
    const wrapper = await open(delivery([product(1), product(2, { quantum: '0.500' })]))
    await wrapper.find('#quantite-2').setValue('0,3')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('#erreur-2').text()).toBe('Ce produit se commande par 0,5.')
    expect(wrapper.find('#quantite-2').attributes('aria-invalid')).toBe('true')
    expect(document.activeElement?.id).toBe('quantite-2')
    await wrapper.find('#quantite-2').setValue('beaucoup')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('#erreur-2').text()).toContain('Écrivez un nombre')
    expect(purchaseApi.saveMine).not.toHaveBeenCalled()
  })

  it('has no field for a sold out product, except when I have some', async () => {
    as('BUYER')
    const soldOut = { quota: '3.000', remaining: '0.000' }
    const wrapper = await open(delivery([product(1, soldOut), product(2, soldOut)]), [
      bought(2, '3.000'),
    ])
    expect(wrapper.find('#quantite-1').exists()).toBe(false)
    expect(wrapper.text()).toContain('Épuisé')
    expect(wrapper.find('#quantite-2').exists()).toBe(true)
  })

  it('locks the fields during the save, and keeps the result when the delivery closes meanwhile', async () => {
    as('BUYER')
    let answer!: (list: MyPurchaseDto[]) => void
    vi.mocked(purchaseApi.saveMine).mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const wrapper = await open(delivery([product(1)]))
    await wrapper.find('#quantite-1').setValue('5')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.find('#quantite-1').attributes('readonly')).toBeDefined()
    vi.mocked(deliveryApi.get).mockResolvedValue(delivery([product(1)], 'FROZEN'))
    answer([bought(1, '2.000', true)])
    await flushPromises()
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('.done').text()).toContain('Produit 1 (2)')
    expect(document.activeElement?.tagName).toBe('H1')
  })

  it('still gives the right limit when the delivery cannot be read again', async () => {
    as('BUYER')
    vi.mocked(purchaseApi.saveMine).mockResolvedValue([bought(1, '3.000')])
    const wrapper = await open(delivery([product(1, { quota: '5.000', remaining: '5.000' })]))
    vi.mocked(deliveryApi.get).mockRejectedValue(axiosError(500))
    await wrapper.find('#quantite-1').setValue('3')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('.done').text()).toBe('Achats enregistrés.')
    expect(wrapper.text()).toContain('Quantité maximale : 5.')
  })

  it('keeps what was typed when the save fails', async () => {
    as('BUYER')
    vi.mocked(purchaseApi.saveMine).mockRejectedValue(
      Object.assign(axiosError(409), {
        response: { status: 409, data: { code: 'DELIVERY_STATE' } },
      }),
    )
    const wrapper = await open(delivery([product(1)]))
    await wrapper.find('#quantite-1').setValue('2')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain("n'accepte plus d'achats")
    expect((wrapper.find('#quantite-1').element as HTMLInputElement).value).toBe('2')
  })

  it('shows my purchases read only once the delivery is frozen, or to someone who does not buy', async () => {
    as('BUYER')
    const frozen = await open(delivery([product(1), product(2)], 'FROZEN'), [bought(2, '1.500')])
    expect(frozen.find('form').exists()).toBe(false)
    expect(frozen.find('tbody').text()).toBe('Produit 22,50 € (kg)1,53,75 €')
    expect(frozen.find('tfoot').text()).toContain('3,75 €')

    as('PRODUCER')
    const seen = await open(delivery([product(1)]))
    expect(seen.find('form').exists()).toBe(false)
    expect(seen.text()).toContain('Seuls les acheteurs du réseau commandent.')
    expect(seen.text()).toContain("Vous n'avez rien commandé.")
  })
})

describe('Preview of a delivery in preparation (G8)', () => {
  it('shows the products as a buyer will see them, with nothing to fill in', async () => {
    as('REFERENT', 'BUYER')
    vi.mocked(deliveryApi.get).mockResolvedValue(
      delivery([product(1, { quantum: '0.500' })], 'PREPARATION'),
    )
    vi.mocked(purchaseApi.mine).mockResolvedValue([])
    const wrapper = mount(PagePurchase, { global })
    await flushPromises()
    expect(wrapper.text()).toContain("Prévisualisation : cette commande n'est pas encore ouverte.")
    expect(wrapper.find('h3').text()).toBe('Produit 1')
    expect(wrapper.text()).toContain('Se commande par 0,5.')
    expect(wrapper.find('form, input').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Enregistrer')
    expect(wrapper.text()).not.toContain('Mes achats')
  })
})

describe('PageMyOrders', () => {
  const message = (id: number, networkId: number | null) =>
    ({ id, networkId, title: `Message ${id}`, text: 'Texte' }) as MessageDto

  it('shows the deliveries of my networks with my total, and the messages', async () => {
    useAuthStore().user = user('NONE', [
      { networkId: 2, roles: ['BUYER'] },
      { networkId: 3, roles: ['CANDIDATE'] },
    ])
    const open = delivery([product(1)])
    const frozen = { ...open, id: 6, name: 'Décembre', state: 'FROZEN' as const, purchaseCount: 0 }
    vi.mocked(deliveryApi.list).mockResolvedValue({ items: [open, frozen], total: 2, pageSize: 10 })
    vi.mocked(deliveryApi.get).mockResolvedValue(open)
    vi.mocked(purchaseApi.mine).mockResolvedValue([bought(1, '2.000')])
    vi.mocked(messageApi.list).mockResolvedValue([message(1, null), message(2, 2)])
    const wrapper = mount(PageMyOrders, { global })
    await flushPromises()
    expect(deliveryApi.list).toHaveBeenCalledExactlyOnceWith(2, ['OPEN', 'ADMINS', 'FROZEN'], 1)
    // Nobody ordered in the second one: no call for it.
    expect(purchaseApi.mine).toHaveBeenCalledExactlyOnceWith(5)
    expect(wrapper.text()).toContain('Vos achats : 1 produit, 5,00 €')
    expect(wrapper.text()).toContain("Vous n'avez rien commandé")
    const links = wrapper.findAllComponents(RouterLinkStub).map((l) => l.text())
    expect(links).toContain('Commander')
    expect(links).toContain('Voir la commande')
    expect(wrapper.find('.card').text()).toContain('Message 2')
    expect(wrapper.find('.card').text()).not.toContain('Message 1')
  })

  it.each([
    ['BUYER', 4, false],
    ['REGULATOR', null, false],
    ['REGULATOR', 4, true],
    ['REFERENT', null, true],
  ] as const)(
    'links a %s of the subgroup %s to the purchases of the members: %s',
    async (role, subgroupId, links) => {
      const me = user('NONE', [{ networkId: 2, roles: [role] }])
      me.memberships[0]!.subgroupId = subgroupId
      useAuthStore().user = me
      vi.mocked(deliveryApi.list).mockResolvedValue({
        items: [{ ...delivery([]), purchaseCount: 0 }],
        total: 1,
        pageSize: 10,
      })
      vi.mocked(messageApi.list).mockResolvedValue([])
      const wrapper = mount(PageMyOrders, { global })
      await flushPromises()
      expect(wrapper.text().includes('Achats des membres')).toBe(links)
    },
  )

  it('keeps the deliveries when the messages do not load, and says it when I have no network', async () => {
    useAuthStore().user = user('NONE')
    vi.mocked(messageApi.list).mockRejectedValue(axiosError(500))
    const wrapper = mount(PageMyOrders, { global })
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain('Les messages ne se chargent pas')
    expect(wrapper.text()).toContain("Vous n'êtes membre d'aucun réseau.")
  })
})
