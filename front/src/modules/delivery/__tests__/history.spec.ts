import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import type { GlobalRole } from '@/modules/auth/types/AuthMeDto'
import { axiosError } from '@/modules/network/__tests__/fixtures'
import MyRank from '../components/MyRank.vue'
import { historyApi } from '../services/history.api'
import PageHistory from '../views/PageHistory.vue'
import PageRanking from '../views/PageRanking.vue'

vi.mock('../services/history.api', () => ({
  historyApi: { mine: vi.fn(), myRank: vi.fn(), ranking: vi.fn() },
}))

beforeEach(() => {
  vi.resetAllMocks()
  setActivePinia(createPinia())
})

async function open(component: object, role: GlobalRole = 'NONE') {
  useAuthStore().user = user(role)
  const wrapper = mount(component, { global: { stubs: { RouterLink: RouterLinkStub } } })
  await flushPromises()
  const button = (name: string) => wrapper.findAll('button').find((b) => b.text() === name)!
  return { wrapper, button }
}

describe('PageHistory (C9)', () => {
  it('groups my purchases by network then by delivery, with the three totals', async () => {
    vi.mocked(historyApi.mine).mockResolvedValue({
      totalCents: 500,
      networks: [
        {
          id: 1,
          name: 'Paniers du Lez',
          totalCents: 500,
          deliveries: [
            {
              id: 9,
              name: 'Décembre',
              state: 'TERMINATED',
              distributionDate: '2026-12-18',
              totalCents: 500,
              items: [
                {
                  productId: 21,
                  name: 'Pommes',
                  unit: 'kg',
                  priceCents: 333,
                  quantity: '1.500',
                  totalCents: 500,
                },
              ],
            },
          ],
        },
      ],
    })
    const { wrapper } = await open(PageHistory)
    expect(wrapper.find('.total').text()).toMatch(/commandes en cours comprises :\s+5,00 €/)
    // Two deliveries can have the same name: the name of the region says the date and the network too.
    const ids = wrapper.find('[role=region]').attributes('aria-labelledby')!.split(' ')
    expect(ids.map((id) => wrapper.find(`#${id}`).text())).toEqual([
      'Décembre',
      'Terminée, distribution le 18/12/2026',
      'Paniers du Lez',
    ])
    expect(wrapper.find('h2').text()).toBe('Paniers du Lez')
    expect(wrapper.find('section').text()).toContain('Terminée, distribution le 18/12/2026')
    expect(wrapper.find('tbody tr').text()).toMatch(/Pommes\s*3,33 € \(kg\)\s*1,5\s*5,00 €/)
    expect(wrapper.find('tfoot').text()).toContain('5,00 €')
  })

  it('says when there is nothing, and retries after an error', async () => {
    vi.mocked(historyApi.mine)
      .mockRejectedValueOnce(axiosError(500))
      .mockResolvedValue({ networks: [], totalCents: 0 })
    const { wrapper, button } = await open(PageHistory)
    expect(wrapper.find('[role=alert]').exists()).toBe(true)
    await button('Réessayer').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain("Vous n'avez encore rien commandé.")
  })
})

describe('MyRank (C10)', () => {
  it.each([
    ['NONE', false],
    ['NATIONAL_ADMIN', true],
  ] as const)(
    'shows my rank; the full ranking only to the national admin (%s)',
    async (role, all) => {
      vi.mocked(historyApi.myRank).mockResolvedValue({ rank: 3, totalCents: 4200 })
      const { wrapper } = await open(MyRank, role)
      expect(wrapper.find('strong').text()).toBe('3')
      expect(wrapper.text()).toContain('42,00 €')
      expect(wrapper.text().includes('Voir le classement')).toBe(all)
    },
  )

  it('explains the absence of a rank, and an error', async () => {
    vi.mocked(historyApi.myRank).mockResolvedValueOnce({ rank: null, totalCents: 0 })
    expect((await open(MyRank)).wrapper.text()).toContain("Vous n'avez pas encore de rang")
    vi.mocked(historyApi.myRank).mockRejectedValueOnce(axiosError(500))
    expect((await open(MyRank)).wrapper.find('[role=alert]').exists()).toBe(true)
  })
})

describe('PageRanking (A8)', () => {
  it('shows the buyers page by page, and retries the page that failed', async () => {
    const row = (rank: number) => ({
      rank,
      userId: rank,
      firstName: 'Ana',
      lastName: `Roy ${rank}`,
      totalCents: 9000,
    })
    vi.mocked(historyApi.ranking)
      .mockResolvedValueOnce({ items: [row(1)], total: 51, pageSize: 50 })
      .mockRejectedValueOnce(axiosError(500))
      .mockResolvedValueOnce({ items: [row(51)], total: 51, pageSize: 50 })
    const { wrapper, button } = await open(PageRanking, 'NATIONAL_ADMIN')
    expect(wrapper.find('[role=status]').text()).toBe('51 acheteurs')
    expect(wrapper.find('tbody tr').text()).toMatch(/1\s*Ana Roy 1\s*90,00 €/)

    await button('Suivant').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').exists()).toBe(true)
    expect(wrapper.find('table').exists()).toBe(false)
    expect(button('Précédent').attributes('disabled')).toBeUndefined()
    await button('Réessayer').trigger('click')
    await flushPromises()
    expect(historyApi.ranking).toHaveBeenLastCalledWith(2)
    expect(wrapper.find('tbody tr').text()).toContain('Roy 51')
  })
  it('keeps the way back on a page that became empty', async () => {
    vi.mocked(historyApi.ranking)
      .mockResolvedValueOnce({ items: [], total: 51, pageSize: 50 })
      .mockResolvedValueOnce({ items: [], total: 50, pageSize: 50 })
    const { wrapper, button } = await open(PageRanking, 'NATIONAL_ADMIN')
    await button('Suivant').trigger('click')
    await flushPromises()
    expect(button('Précédent').attributes('disabled')).toBeUndefined()
    expect(wrapper.text()).toContain("Il n'y a plus d'acheteur sur cette page.")
  })
  it('says when nobody is ranked yet', async () => {
    vi.mocked(historyApi.ranking).mockResolvedValue({ items: [], total: 0, pageSize: 50 })
    const { wrapper } = await open(PageRanking, 'NATIONAL_ADMIN')
    expect(wrapper.find('[role=status]').text()).toBe('Aucun acheteur dans le classement')
  })
})
