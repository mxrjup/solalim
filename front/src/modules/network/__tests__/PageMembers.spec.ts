import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { AxiosError, AxiosHeaders } from 'axios'
import { networkApi } from '../services/network.api'
import { candidacyAnswerApi } from '../services/candidacyAnswer.api'
import { memberApi } from '../services/member.api'
import { subgroupApi } from '../services/subgroup.api'
import PageMembers from '../views/PageMembers.vue'
import type { MemberDto } from '../types/MemberDto'
import { montpellier, network } from './fixtures'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import type { GlobalRole } from '@/modules/auth/types/AuthMeDto'

vi.mock('../services/network.api', () => ({ networkApi: { getOne: vi.fn() } }))
vi.mock('../services/candidacyAnswer.api', () => ({
  candidacyAnswerApi: { setValidation: vi.fn() },
}))
vi.mock('../services/member.api', () => ({ memberApi: { list: vi.fn(), update: vi.fn() } }))
vi.mock('../services/subgroup.api', () => ({ subgroupApi: { list: vi.fn() } }))

const member = (userId: number, lastName: string, extra: Partial<MemberDto> = {}): MemberDto => ({
  userId,
  firstName: 'Léa',
  lastName,
  email: `${lastName.toLowerCase()}@example.org`,
  phone: null,
  active: true,
  roles: ['BUYER'],
  subgroupId: null,
  validFrom: '2026-01-01T00:00:00.000Z',
  ...extra,
})

const apiError = (status: number, code?: string) =>
  new AxiosError('x', String(status), undefined, undefined, {
    status,
    statusText: 'x',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: code ? { code } : {},
  })

let mounted: VueWrapper | undefined

async function mountPage(globalRole: GlobalRole = 'NATIONAL_ADMIN') {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().user = user(globalRole)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/network/:id/membres', component: PageMembers },
      { path: '/:p(.*)', component: { template: '<p/>' } },
    ],
  })
  await router.push('/network/2/membres')
  const wrapper = mount(PageMembers, {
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

describe('PageMembers', () => {
  it('lists the members in name order with their roles and sub-group', async () => {
    vi.mocked(memberApi.list).mockResolvedValue([
      member(4, 'Roux', { roles: ['PRODUCER', 'REGULATOR'], subgroupId: 7, phone: '0600000000' }),
      member(3, 'Blanc', { active: false }),
    ])
    const { wrapper } = await mountPage()

    expect(memberApi.list).toHaveBeenCalledWith(2)
    expect(wrapper.findAll('li h2').map((h) => h.text())).toEqual([
      'Léa Blanc (compte arrêté)',
      'Léa Roux',
    ])
    const checked = (id: string) => (wrapper.get(id).element as HTMLInputElement).checked
    expect(checked('#role-3-BUYER')).toBe(true)
    expect(checked('#role-4-BUYER')).toBe(false)
    expect(checked('#role-4-REGULATOR')).toBe(true)
    expect((wrapper.get('#sous-groupe-4').element as HTMLSelectElement).value).toBe('7')
    expect(wrapper.get('label[for="sous-groupe-4"]').text()).toBe('Sous-groupe de Léa Roux')
    expect(wrapper.text()).toContain('0600000000')
  })

  it('saves the changed roles and sub-group only, then says it', async () => {
    vi.mocked(memberApi.list).mockResolvedValue([member(3, 'Blanc')])
    vi.mocked(memberApi.update).mockResolvedValue(
      member(3, 'Blanc', { roles: ['BUYER', 'PRODUCER'], subgroupId: 7 }),
    )
    const { wrapper } = await mountPage()

    await wrapper.get('#role-3-PRODUCER').setValue(true)
    await wrapper.get('#sous-groupe-3').setValue('7')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    // Only what changed: a field changed meanwhile by another manager is not overwritten.
    expect(memberApi.update).toHaveBeenCalledWith(2, 3, { isProducer: true, subgroupId: 7 })
    expect(wrapper.get('[role=status]').text()).toBe('Rôles de Léa Blanc enregistrés.')
  })

  it('refuses a regulator without a sub-group before calling the API', async () => {
    vi.mocked(memberApi.list).mockResolvedValue([member(3, 'Blanc')])
    const { wrapper } = await mountPage()

    await wrapper.get('#role-3-REGULATOR').setValue(true)
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(memberApi.update).not.toHaveBeenCalled()
    expect(wrapper.get('[role=alert]').text()).toBe(
      'Sous-groupe de Léa Blanc : un régulateur doit avoir un sous-groupe.',
    )
    expect(document.activeElement?.id).toBe('sous-groupe-3')
  })

  it('says when a member leaves the network', async () => {
    vi.mocked(memberApi.list).mockResolvedValue([member(3, 'Blanc')])
    vi.mocked(memberApi.update).mockResolvedValue(
      member(3, 'Blanc', { roles: [], validFrom: null }),
    )
    const { wrapper } = await mountPage()

    await wrapper.get('#role-3-BUYER').setValue(false)
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(memberApi.update).toHaveBeenCalledWith(2, 3, { isBuyer: false })
    expect(wrapper.get('[role=status]').text()).toBe("Léa Blanc n'est plus membre du réseau.")
    expect(wrapper.find('li h2').exists()).toBe(false)
    expect(document.activeElement?.id).toBe('titre-membres')
  })

  it('calls nothing when nothing changed', async () => {
    vi.mocked(memberApi.list).mockResolvedValue([member(3, 'Blanc')])
    const { wrapper } = await mountPage()

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(memberApi.update).not.toHaveBeenCalled()
    expect(wrapper.get('[role=status]').text()).toBe('Aucun changement pour Léa Blanc.')
  })

  it.each([
    [
      apiError(403, 'SELF_ACTION'),
      'Vous ne pouvez pas changer vous-même votre rôle acheteur ou candidat.',
    ],
    [apiError(403, 'FORBIDDEN'), 'Seul un admin national peut changer ce compte.'],
    [
      apiError(409, 'CONCURRENT_CHANGE'),
      'Ce membre a changé entre-temps. Rechargez la page, puis réessayez.',
    ],
  ])('shows the refusal in French (%#)', async (err, text) => {
    vi.mocked(memberApi.list).mockResolvedValue([member(3, 'Blanc')])
    vi.mocked(memberApi.update).mockRejectedValue(err)
    const { wrapper } = await mountPage()

    await wrapper.get('#role-3-CANDIDATE').setValue(true)
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[role=alert]').text()).toBe(text)
  })

  it('turns the automatic validation on, and keeps the old value after a failure (G3)', async () => {
    vi.mocked(memberApi.list).mockResolvedValue([])
    vi.mocked(candidacyAnswerApi.setValidation).mockResolvedValueOnce(undefined)
    const { wrapper } = await mountPage()
    const toggle = wrapper.findAll('button').find((b) => b.text().includes('validation'))!
    await toggle.trigger('click')
    await flushPromises()
    expect(candidacyAnswerApi.setValidation).toHaveBeenCalledWith(2, true)
    expect(wrapper.get('[role=status]').text()).toBe('Validation automatique activée.')
    expect(toggle.text()).toBe('Désactiver la validation automatique')

    vi.mocked(candidacyAnswerApi.setValidation).mockRejectedValueOnce(apiError(500))
    await toggle.trigger('click')
    await flushPromises()
    expect(candidacyAnswerApi.setValidation).toHaveBeenLastCalledWith(2, false)
    expect(wrapper.get('[role=alert]').text()).toContain('Réessayez')
    expect(toggle.text()).toBe('Désactiver la validation automatique')
  })

  it('offers to retry when the list cannot be read', async () => {
    vi.mocked(memberApi.list).mockRejectedValueOnce(apiError(500))
    vi.mocked(memberApi.list).mockResolvedValueOnce([])
    const { wrapper } = await mountPage()

    expect(wrapper.find('[role=alert]').exists()).toBe(true)
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Réessayer')!
      .trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain("Ce réseau n'a pas encore de membre.")
  })

  it('sends an account without the right to the 403 page', async () => {
    const { router } = await mountPage('NONE')
    expect(router.currentRoute.value.path).toBe('/interdit')
    expect(memberApi.list).not.toHaveBeenCalled()
  })
})
