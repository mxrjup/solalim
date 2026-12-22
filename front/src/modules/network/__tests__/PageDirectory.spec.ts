import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { AxiosError, AxiosHeaders } from 'axios'
import { networkApi } from '../services/network.api'
import { memberApi } from '../services/member.api'
import { subgroupApi } from '../services/subgroup.api'
import PageDirectory from '../views/PageDirectory.vue'
import type { DirectoryEntryDto } from '../types/MemberDto'
import { montpellier, network } from './fixtures'

vi.mock('../services/network.api', () => ({ networkApi: { getOne: vi.fn() } }))
vi.mock('../services/member.api', () => ({ memberApi: { directory: vi.fn() } }))
vi.mock('../services/subgroup.api', () => ({ subgroupApi: { list: vi.fn() } }))

const entry = (
  userId: number,
  lastName: string,
  extra: Partial<DirectoryEntryDto> = {},
): DirectoryEntryDto => ({
  userId,
  firstName: 'Léa',
  lastName,
  email: `${lastName.toLowerCase()}@example.org`,
  phone: null,
  active: true,
  roles: ['PRODUCER'],
  subgroupId: null,
  lastPurchaseAt: null,
  ...extra,
})

const apiError = (status: number) =>
  new AxiosError('x', String(status), undefined, undefined, {
    status,
    statusText: 'x',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: {},
  })

let mounted: VueWrapper | undefined

async function mountPage() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/network/:id/annuaire', component: PageDirectory },
      { path: '/:p(.*)', component: { template: '<p/>' } },
    ],
  })
  await router.push('/network/2/annuaire')
  const wrapper = mount(PageDirectory, {
    global: { plugins: [router, pinia] },
    attachTo: document.body,
  })
  mounted = wrapper
  await flushPromises()
  return { wrapper, router }
}

afterEach(() => mounted?.unmount())

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(networkApi.getOne).mockResolvedValue({ ...network(2), commune: montpellier })
  vi.mocked(subgroupApi.list).mockResolvedValue([{ id: 7, networkId: 2, name: 'Halle' }])
})

describe('PageDirectory', () => {
  it('shows a member the people to contact, without filter or purchase date (C14)', async () => {
    vi.mocked(memberApi.directory).mockResolvedValue({
      scope: 'MEMBER',
      entries: [
        entry(3, 'Blanc', { roles: ['REFERENT'], phone: '06 00 00 00 00' }),
        entry(4, 'Roux', { roles: ['REGULATOR'], subgroupId: 7 }),
      ],
    })
    const { wrapper } = await mountPage()

    expect(memberApi.directory).toHaveBeenCalledWith(2, undefined)
    expect(wrapper.find('select').exists()).toBe(false)
    expect(wrapper.findAll('h2').map((h) => h.text())).toEqual(['Léa Blanc', 'Léa Roux'])
    expect(wrapper.text()).toContain('Référent du réseau')
    expect(wrapper.text()).toContain('Sous-groupe : Halle')
    expect(wrapper.text()).not.toContain('Dernier achat')
    expect(wrapper.get('a[href="tel:0600000000"]').text()).toBe('06 00 00 00 00')
    expect(wrapper.get('a[href="mailto:blanc@example.org"]').text()).toBe('blanc@example.org')
    expect(wrapper.get('[role=status]').text()).toBe('2 personne(s).')
  })

  it('lets a manager filter by sub-group and shows the last purchase (G14)', async () => {
    vi.mocked(memberApi.directory).mockResolvedValue({
      scope: 'FULL',
      entries: [entry(3, 'Blanc', { roles: ['BUYER', 'CANDIDATE'], active: false })],
    })
    const { wrapper } = await mountPage()

    expect(wrapper.get('label[for="filtre-sous-groupe"]').text()).toBe('Sous-groupe')
    expect(wrapper.text()).toContain('Léa Blanc (compte arrêté)')
    expect(wrapper.text()).toContain('Acheteur, Candidat')
    expect(wrapper.text()).toContain('Dernier achat : aucun')

    await wrapper.get('select').setValue('7')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(memberApi.directory).toHaveBeenLastCalledWith(2, 7)
  })

  it('sends a candidate or a stranger to the forbidden page', async () => {
    vi.mocked(memberApi.directory).mockRejectedValue(apiError(403))
    const { router } = await mountPage()
    expect(router.currentRoute.value.path).toBe('/interdit')
  })

  it('says when the directory cannot be read and lets the user try again', async () => {
    vi.mocked(memberApi.directory).mockRejectedValueOnce(apiError(500))
    const { wrapper } = await mountPage()
    expect(wrapper.find('[role=alert]').exists()).toBe(true)

    vi.mocked(memberApi.directory).mockResolvedValue({ scope: 'MEMBER', entries: [] })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Réessayer')!
      .trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').exists()).toBe(false)
    expect(wrapper.get('[role=status]').text()).toBe('Personne à afficher.')
  })
})
