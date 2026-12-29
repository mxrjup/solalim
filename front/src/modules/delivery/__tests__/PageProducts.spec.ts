import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'
import { axiosError, network } from '@/modules/network/__tests__/fixtures'
import { networkApi } from '@/modules/network/services/network.api'
import { deliveryApi } from '../services/delivery.api'
import { productApi } from '../services/product.api'
import { squareImage } from '../squareImage'
import { frenchDecimal, priceText, toCents, type DeliveryState, type ProductDto } from '../types'
import PageProducts from '../views/PageProducts.vue'

vi.mock('@/modules/network/services/network.api', () => ({ networkApi: { getOne: vi.fn() } }))
vi.mock('../services/delivery.api', () => ({ deliveryApi: { get: vi.fn() } }))
vi.mock('../services/product.api', () => ({
  productApi: {
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    order: vi.fn(),
    setImage: vi.fn(),
  },
}))
vi.mock('../squareImage', () => ({ squareImage: vi.fn() }))

const product = (id: number, extra: Partial<ProductDto> = {}): ProductDto => ({
  id,
  name: `Produit ${id}`,
  priceCents: 250,
  unit: '500g',
  packageQuantity: null,
  quota: null,
  quantum: '1.000',
  unitWeight: '0.500',
  description: '',
  imageUrl: null,
  position: id,
  remaining: null,
  ...extra,
})

function deliver(products: ProductDto[], state: DeliveryState = 'OPEN') {
  vi.mocked(deliveryApi.get).mockResolvedValue({
    id: 5,
    networkId: 2,
    name: 'Janvier 2027',
    state,
    producer: { id: 1, firstName: 'Ana', lastName: 'Martin' },
    description: '',
    freezeDate: null,
    distributionDate: null,
    purchaseCount: 0,
    products,
  })
}

let mounted: VueWrapper | undefined
async function open(who: AuthMeDto = user('NATIONAL_ADMIN')) {
  useAuthStore().user = who
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/commandes/:id/produits', component: PageProducts },
      { path: '/:p(.*)', component: { template: '<p/>' } },
    ],
  })
  await router.push('/commandes/5/produits')
  const wrapper = mount(PageProducts, { global: { plugins: [router] }, attachTo: document.body })
  mounted = wrapper
  await flushPromises()
  const field = (label: string) => {
    const id = wrapper
      .findAll('label')
      .find((l) => l.text().startsWith(label))!
      .attributes('for')
    return wrapper.find<HTMLInputElement>(`[id="${id}"]`)
  }
  const submit = async () => {
    await wrapper.find('form').trigger('submit')
    await flushPromises()
  }
  const click = async (label: string) => {
    await wrapper.find(`[aria-label="${label}"]`).trigger('click')
    await flushPromises()
  }
  const names = () => wrapper.findAll('h3').map((h) => h.text())
  const pick = async () => {
    const input = field('Image')
    Object.defineProperty(input.element, 'files', { value: [new File(['x'], 'a.png')] })
    await input.trigger('change')
  }
  return { wrapper, field, submit, click, names, pick }
}

afterEach(() => mounted?.unmount())
beforeEach(() => {
  setActivePinia(createPinia())
  vi.resetAllMocks()
  // jsdom has no <dialog> methods.
  HTMLDialogElement.prototype.showModal = vi.fn()
  HTMLDialogElement.prototype.close = vi.fn()
  vi.mocked(networkApi.getOne).mockResolvedValue(network(2))
  deliver([product(1), product(2), product(3)])
})

describe('amounts', () => {
  it('reads and writes prices and quantities without float errors', () => {
    expect(['2,5', '1.15', ' 3 ', '0,05'].map(toCents)).toEqual([250, 115, 300, 5])
    expect(['', 'x', '-1', '1,234', '1 000'].map(toCents)).toEqual([null, null, null, null, null])
    expect(priceText(115)).toBe('1,15')
    expect(['0.500', '12.000', '1.250'].map(frenchDecimal)).toEqual(['0,5', '12', '1,25'])
  })
})

describe('PageProducts', () => {
  it('shows each product with its filled facts', async () => {
    deliver([
      product(1, {
        packageQuantity: '6.000',
        quota: '10.000',
        remaining: '4.500',
        quantum: '0.500',
      }),
      product(2, { unitWeight: null }),
    ])
    const { wrapper } = await open()
    expect(wrapper.findAll('.price').map((p) => p.text())).toContain('2,50 € par unité (500g)')
    expect(wrapper.findAll('.facts').map((f) => f.findAll('li').map((li) => li.text()))).toEqual([
      ['Carton de 6', 'Quota : 10, reste 4,5', 'Se commande par 0,5', 'Poids : 0,5 kg'],
      ['Sans quota'],
    ])
  })

  it('adds a product, with the price in cents and the picture reduced', async () => {
    const small = new Blob(['jpeg'])
    vi.mocked(squareImage).mockResolvedValue(small)
    vi.mocked(productApi.create).mockResolvedValue(product(4, { name: 'Miel' }))
    vi.mocked(productApi.setImage).mockResolvedValue(
      product(4, { name: 'Miel', imageUrl: '/i.jpg' }),
    )
    const { wrapper, field, submit, names, pick } = await open()
    await field('Nom').setValue('Miel')
    await field('Prix').setValue('1,15')
    await field('Unité').setValue('0,5 kg')
    await field('Quota').setValue('10')
    await pick()
    await submit()

    // No weight sent: the back reads it in the unit.
    expect(productApi.create).toHaveBeenCalledWith(5, {
      name: 'Miel',
      priceCents: 115,
      unit: '0,5 kg',
      packageQuantity: null,
      quota: '10',
      quantum: '1',
      description: '',
    })
    expect(productApi.setImage).toHaveBeenCalledWith(4, small)
    expect(names()).toEqual(['Produit 1', 'Produit 2', 'Produit 3', 'Miel'])
    expect(wrapper.find('img').attributes('src')).toBe('/i.jpg')
    expect(wrapper.find('[role=status]').text()).toBe('Produit « Miel » ajouté.')
    expect(field('Nom').element.value).toBe('')
    expect(document.activeElement?.textContent).toBe('Liste des produits')
  })

  it('does not create the product twice when only its picture fails', async () => {
    vi.mocked(squareImage).mockResolvedValue(new Blob(['jpeg']))
    vi.mocked(productApi.create).mockResolvedValue(product(4, { name: 'Miel' }))
    vi.mocked(productApi.update).mockResolvedValue(product(4, { name: 'Miel' }))
    vi.mocked(productApi.setImage)
      .mockRejectedValueOnce(axiosError(500))
      .mockResolvedValue(product(4, { name: 'Miel' }))
    const { wrapper, field, submit, names, pick } = await open()
    await field('Nom').setValue('Miel')
    await field('Prix').setValue('2')
    await field('Unité').setValue('0,5 kg')
    await pick()
    await submit()
    expect(wrapper.find('form [role=alert]').text()).toContain('mais pas son image')
    await submit()
    expect(productApi.create).toHaveBeenCalledTimes(1)
    // The weight the back read in the unit is not erased.
    expect(productApi.update).toHaveBeenCalledWith(4, {})
    expect(names()).toHaveLength(4)
  })

  it('refuses a wrong price and an unreadable picture before any call', async () => {
    vi.mocked(squareImage).mockRejectedValue(new Error('x'))
    const { wrapper, field, submit, pick } = await open()
    await field('Nom').setValue('Miel')
    await field('Unité').setValue('pot')
    await field('Prix').setValue('deux')
    await submit()
    expect(wrapper.find('.field-error').text()).toContain('Prix : montant attendu')
    await field('Prix').setValue('2')
    await pick()
    await submit()
    expect(wrapper.find('.field-error').text()).toContain("Image : ce fichier n'est pas une image")
    expect(productApi.create).not.toHaveBeenCalled()
  })

  it('changes a product: only what changed is sent', async () => {
    vi.mocked(productApi.update).mockResolvedValue(product(2, { name: 'Noix' }))
    const { field, submit, click, names } = await open()
    await click('Modifier Produit 2')
    expect(document.activeElement).toBe(field('Nom').element)
    expect(field('Prix').element.value).toBe('2,50')
    expect(field('Poids').element.value).toBe('0,5')
    await field('Nom').setValue('Noix')
    await submit()
    // An old quota sent again would cut the purchases made since (#434).
    expect(productApi.update).toHaveBeenCalledWith(2, { name: 'Noix' })
    expect(names()).toEqual(['Produit 1', 'Noix', 'Produit 3'])

    await click('Modifier Noix')
    await field('Poids').setValue('')
    await submit()
    expect(vi.mocked(productApi.update).mock.calls[1]![1]).toEqual({ unitWeight: null })
  })

  it('sends a quota that changed, and null when it is emptied', async () => {
    const limited = product(1, { quota: '10.000', quantum: '0.500', packageQuantity: '6.000' })
    deliver([limited])
    vi.mocked(productApi.update).mockResolvedValue({ ...limited, quota: '20.000' })
    const { field, submit, click } = await open()
    await click('Modifier Produit 1')
    expect(field('Quota').element.value).toBe('10')
    await field('Quota').setValue('20')
    await field('Prix').setValue('3')
    await submit()
    expect(productApi.update).toHaveBeenLastCalledWith(1, { quota: '20', priceCents: 300 })
    await click('Modifier Produit 1')
    await field('Quota').setValue('')
    await submit()
    expect(productApi.update).toHaveBeenLastCalledWith(1, { quota: null })
  })

  it('shows the errors of the API under their fields', async () => {
    vi.mocked(productApi.update).mockRejectedValue(
      axiosError(400, [
        'quota must be a decimal number (3 digits at most after the point)',
        'quantum must be above 0',
      ]),
    )
    const { wrapper, submit, click } = await open()
    await click('Modifier Produit 1')
    await submit()
    expect(wrapper.findAll('.field-error').map((e) => e.text())).toEqual([
      'Quota : nombre attendu, avec 7 chiffres au plus avant la virgule et 3 après.',
      'Fraction commandable : nombre plus grand que 0 attendu.',
    ])
  })

  it('moves a product and keeps the focus on it', async () => {
    vi.mocked(productApi.order).mockResolvedValue([product(3), product(1), product(2)])
    const { wrapper, click, names } = await open()
    expect(wrapper.find('#monter-1').exists()).toBe(false)
    expect(wrapper.find('#descendre-3').exists()).toBe(false)
    await click('Monter Produit 2')
    expect(productApi.order).toHaveBeenCalledWith(5, [2, 1, 3])
    expect(names()).toEqual(['Produit 3', 'Produit 1', 'Produit 2'])
    expect(wrapper.find('[role=status]').text()).toBe('Produit « Produit 2 » : place 1 sur 3.')
    expect(document.activeElement?.id).toBe('monter-2')

    // First of the list: « Monter » is gone, the focus goes to « Descendre ».
    vi.mocked(productApi.order).mockResolvedValue([product(1), product(3), product(2)])
    await click('Monter Produit 1')
    expect(document.activeElement?.id).toBe('descendre-1')
  })

  it('deletes after the confirmation, and explains a product with purchases', async () => {
    const bought = axiosError(409)
    Object.assign(bought.response.data, { code: 'PRODUCT_HAS_PURCHASES' })
    vi.mocked(productApi.remove).mockRejectedValueOnce(bought).mockResolvedValue()
    const { wrapper, click, names } = await open()
    const confirm = async () => {
      await click('Supprimer Produit 1')
      await wrapper
        .findAll('dialog button')
        .find((b) => b.text() === 'Supprimer définitivement')!
        .trigger('click')
      await flushPromises()
    }
    await confirm()
    expect(wrapper.find('[role=alert]').text()).toContain('Ce produit a des achats')
    await confirm()
    expect(names()).toEqual(['Produit 2', 'Produit 3'])
  })

  it('only shows the products of a frozen delivery, or to someone who may not change them', async () => {
    const producer = user('NONE', [{ networkId: 2, roles: ['PRODUCER'] }])
    const other = { ...producer, id: 9 }
    for (const [who, state, may] of [
      [producer, 'OPEN', true],
      [other, 'OPEN', false],
      [producer, 'FROZEN', false],
    ] as const) {
      deliver([product(1)], state)
      const { wrapper, names } = await open(who)
      expect(names()).toEqual(['Produit 1'])
      expect(wrapper.find('form').exists()).toBe(may)
      expect(wrapper.find('#modifier-1').exists()).toBe(may)
      wrapper.unmount()
    }
  })
})
