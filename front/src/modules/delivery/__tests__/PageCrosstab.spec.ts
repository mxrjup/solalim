import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'
import { axiosError, network } from '@/modules/network/__tests__/fixtures'
import { networkApi } from '@/modules/network/services/network.api'
import { crosstabApi, type CrosstabDto } from '../services/crosstab.api'
import PageCrosstab from '../views/PageCrosstab.vue'

vi.mock('vue-router', () => ({ useRoute: () => ({ params: { id: '2' } }) }))
vi.mock('@/modules/network/services/network.api', () => ({ networkApi: { getOne: vi.fn() } }))

const data: CrosstabDto = {
  deliveries: [
    { id: 6, name: 'Février', state: 'OPEN' },
    { id: 5, name: 'Janvier', state: 'FROZEN' },
  ],
  total: 12,
  pageSize: 10,
  buyers: [
    { userId: 7, firstName: 'Ana', lastName: 'Roy', amounts: [500, null], totalCents: 500 },
    { userId: 8, firstName: 'Zoé', lastName: 'Verger', amounts: [1000, 250], totalCents: 1250 },
  ],
  totals: { amounts: [1500, 250], totalCents: 1750 },
}
const nothing: CrosstabDto = {
  ...data,
  deliveries: [],
  total: 0,
  buyers: [],
  totals: { amounts: [], totalCents: 0 },
}
const RUNNING = ['OPEN', 'ADMINS', 'FROZEN']

enableAutoUnmount(afterEach)
const get = vi.spyOn(crosstabApi, 'get')
beforeEach(() => {
  setActivePinia(createPinia())
  vi.resetAllMocks()
  vi.mocked(networkApi.getOne).mockResolvedValue(network(2))
  get.mockResolvedValue(data)
})

async function open(who: AuthMeDto = user('NATIONAL_ADMIN')) {
  useAuthStore().user = who
  const wrapper = mount(PageCrosstab, {
    global: { stubs: { RouterLink: RouterLinkStub } },
    attachTo: document.body,
  })
  await flushPromises()
  return {
    wrapper,
    status: () => wrapper.find('[role=status]').text(),
    button: (name: string) => wrapper.findAll('button').find((b) => b.text() === name)!,
  }
}

describe('PageCrosstab (G12)', () => {
  it('shows the amount of each buyer in each delivery, with the totals', async () => {
    const { wrapper, status } = await open()
    expect(get).toHaveBeenCalledExactlyOnceWith(2, { states: RUNNING, page: 1, mine: false })
    const rows = wrapper.findAll('tr').map((r) => r.findAll('th, td').map((c) => c.text()))
    expect(rows).toEqual([
      ['Acheteur', 'Février (ouverte)', 'Janvier (gelée)', 'Total'],
      ['Ana Roy', '5,00 €', '', '5,00 €'],
      ['Zoé Verger', '10,00 €', '2,50 €', '12,50 €'],
      ['Total', '15,00 €', '2,50 €', '17,50 €'],
    ])
    expect(status()).toBe('12 commandes, 2 acheteurs sur cette page')
  })

  it('asks for the chosen states from page 1, and the PDF is the table on screen', async () => {
    const { wrapper, status, button } = await open()
    let answer!: (value: CrosstabDto) => void
    get.mockReturnValueOnce(new Promise((r) => (answer = r)))
    await button('Suivant').trigger('click')
    // The buttons stay during the load: the keyboard focus is on one of them.
    expect(button('Suivant').exists()).toBe(true)
    expect(wrapper.find('table').exists()).toBe(false)
    answer(data)
    await flushPromises()
    expect(get).toHaveBeenLastCalledWith(2, { states: RUNNING, page: 2, mine: false })

    await wrapper.find('input[value=TERMINATED]').setValue(true)
    await flushPromises()
    const states = [...RUNNING, 'TERMINATED']
    expect(get).toHaveBeenLastCalledWith(2, { states, page: 1, mine: false })
    const pdf = new URL(wrapper.find('a[download]').attributes('href')!, 'http://localhost')
    expect(pdf.pathname).toMatch(/\/network\/2\/crosstab\/pdf$/)
    expect(Object.fromEntries(pdf.searchParams)).toEqual({ state: states.join(','), page: '1' })

    const calls = get.mock.calls.length
    for (const s of states) await wrapper.find(`input[value=${s}]`).setValue(false)
    await flushPromises()
    expect(status()).toBe('Choisissez au moins un état.')
    expect(wrapper.find('table').exists()).toBe(false)
    // The last box asks for nothing: the API refuses an empty list.
    expect(get.mock.calls.length).toBe(calls + states.length - 1)
  })

  it('drops the late answer of the states chosen before', async () => {
    const { wrapper, status } = await open()
    let late!: (value: CrosstabDto) => void
    get.mockReturnValueOnce(new Promise((r) => (late = r))).mockResolvedValueOnce(nothing)
    await wrapper.find('input[value=TERMINATED]').setValue(true)
    await wrapper.find('input[value=OPEN]').setValue(false)
    await flushPromises()
    late(data)
    await flushPromises()
    expect(status()).toBe('Aucune commande dans ces états.')
    expect(wrapper.find('table').exists()).toBe(false)
  })

  it.each([
    [['PRODUCER'], true],
    [['PRODUCER', 'REFERENT'], false],
    // The subgroup columns would be missing with « mine ».
    [['PRODUCER', 'REGULATOR'], false],
  ] as const)('asks only for the own deliveries of %j: %s', async (roles, mine) => {
    const { wrapper } = await open(user('NONE', [{ networkId: 2, roles: [...roles] }]))
    expect(get).toHaveBeenCalledWith(2, { states: RUNNING, page: 1, mine })
    expect(wrapper.text().includes('Vous voyez seulement vos commandes.')).toBe(mine)
    expect(wrapper.text().includes('seulement votre sous-groupe')).toBe(
      (roles as readonly string[]).includes('REGULATOR'),
    )
    const pdf = new URL(wrapper.find('a[download]').attributes('href')!, 'http://localhost')
    expect(pdf.searchParams.get('scope')).toBe(mine ? 'mine' : null)
  })

  it('explains a refusal, and retries the page that failed', async () => {
    const { wrapper, button } = await open()
    get.mockRejectedValueOnce(axiosError(403))
    await button('Suivant').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain("d'aucune de ces commandes")
    await button('Réessayer').trigger('click')
    expect(document.activeElement?.tagName).toBe('H1')
    await flushPromises()
    expect(get).toHaveBeenLastCalledWith(2, { states: RUNNING, page: 2, mine: false })
    expect(wrapper.find('table').exists()).toBe(true)
  })

  it('says when nobody bought anything', async () => {
    get.mockResolvedValue({ ...data, buyers: [] })
    expect((await open()).wrapper.text()).toContain('Aucun achat dans ces commandes.')
  })
})
