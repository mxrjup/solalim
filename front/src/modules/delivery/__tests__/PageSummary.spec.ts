import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { axiosError } from '@/modules/network/__tests__/fixtures'
import { subgroupApi } from '@/modules/network/services/subgroup.api'
import { deliveryApi } from '../services/delivery.api'
import { purchaseApi } from '../services/purchase.api'
import type { PurchaseSummaryDto } from '../summary'
import type { DeliveryDetailDto } from '../types'
import PageSummary from '../views/PageSummary.vue'

vi.mock('vue-router', () => ({ useRoute: () => ({ params: { id: '5' } }) }))
vi.mock('../services/delivery.api', () => ({ deliveryApi: { get: vi.fn() } }))
vi.mock('../services/purchase.api', () => ({ purchaseApi: { summary: vi.fn() } }))
vi.mock('@/modules/network/services/subgroup.api', () => ({ subgroupApi: { list: vi.fn() } }))

const product = (productId: number, name: string, quantity: string) => ({
  productId,
  name,
  unit: 'kg',
  priceCents: 250,
  quantity,
  packages: null,
  weightKg: null,
  amountCents: 0,
})
const buyer = (userId: number, firstName: string, subgroupId: number | null) => ({
  userId,
  firstName,
  lastName: 'Roy',
  subgroupId,
  weightKg: '0.000',
  amountCents: 0,
  lines: [],
})
const summary: PurchaseSummaryDto = {
  products: [
    {
      ...product(1, 'Pommes', '7.500'),
      packages: 2,
      weightKg: '3.750',
      amountCents: 1875,
    },
    product(2, 'Miel', '0.000'),
  ],
  buyers: [
    {
      ...buyer(7, 'Ana', 30),
      weightKg: '3.750',
      amountCents: 1875,
      lines: [{ productId: 1, quantity: '7.500', amountCents: 1875 }],
    },
    buyer(8, 'Zoé', null),
  ],
  totals: { weightKg: '3.750', amountCents: 1875 },
}

async function open() {
  const wrapper = mount(PageSummary, { global: { stubs: { RouterLink: RouterLinkStub } } })
  await flushPromises()
  const rows = (table: number) =>
    wrapper
      .findAll('table')
      [table]!.findAll('tbody tr')
      .map((r) => r.findAll('th, td').map((c) => c.text()))
  return { wrapper, rows }
}

describe('PageSummary (G11)', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(deliveryApi.get).mockResolvedValue({
      id: 5,
      networkId: 2,
      name: 'Janvier',
    } as DeliveryDetailDto)
    vi.mocked(purchaseApi.summary).mockResolvedValue(summary)
    vi.mocked(subgroupApi.list).mockResolvedValue([
      { id: 30, networkId: 2, name: 'Nord' },
      { id: 31, networkId: 2, name: 'Sans acheteur' },
    ])
  })

  it('shows the totals by product and by buyer, the empty ones only on demand', async () => {
    const { wrapper, rows } = await open()
    expect(rows(0)).toEqual([['Pommes', '2,50 € (kg)', '7,5', '2', '3,75 kg', '18,75 €']])
    expect(rows(1)).toEqual([['Ana Roy', 'Pommes : 7,5, soit 18,75 €', '3,75 kg', '18,75 €']])
    expect(wrapper.find('[role=status]').text()).toBe('Total : 18,75 €, 3,75 kg')

    await wrapper.find('#vides').setValue(true)
    expect(rows(0)[1]).toEqual(['Miel', '2,50 € (kg)', '0', '', '', '0,00 €'])
    expect(rows(1)[1]![1]).toBe('Aucun achat')
  })

  it('reads the totals of one subgroup, and hides the old ones when it fails', async () => {
    const { wrapper } = await open()
    expect(wrapper.findAll('option').map((o) => o.text())).toEqual(['Tous les acheteurs', 'Nord'])
    vi.mocked(purchaseApi.summary).mockRejectedValueOnce(axiosError(500))
    await wrapper.find('select').setValue(30)
    await flushPromises()
    expect(purchaseApi.summary).toHaveBeenLastCalledWith(5, 30)
    expect(wrapper.find('[role=alert]').exists()).toBe(true)
    expect(wrapper.find('table').exists()).toBe(false)

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Réessayer')!
      .trigger('click')
    await flushPromises()
    expect(purchaseApi.summary).toHaveBeenLastCalledWith(5, 30)
    expect(wrapper.find('table').exists()).toBe(true)
    // The choice of the other subgroups stays.
    expect(wrapper.findAll('option')).toHaveLength(2)
  })
})
