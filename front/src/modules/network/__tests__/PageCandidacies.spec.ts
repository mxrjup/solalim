import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { candidacyAnswerApi } from '../services/candidacyAnswer.api'
import PageCandidacies from '../views/PageCandidacies.vue'
import type { PendingCandidacyDto } from '../types/PendingCandidacyDto'
import { AxiosError, AxiosHeaders } from 'axios'
import { axiosError } from './fixtures'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'

vi.mock('../services/candidacyAnswer.api', () => ({
  candidacyAnswerApi: { pending: vi.fn(), answer: vi.fn() },
}))
// Small, so that a full list stays fast to empty.
vi.mock('../types/PendingCandidacyDto', () => ({ PENDING_LIMIT: 3 }))
const { pending, answer } = vi.mocked(candidacyAnswerApi)

const candidacy = (userId: number, networkId = 3): PendingCandidacyDto => ({
  networkId,
  networkName: `Réseau ${networkId}`,
  userId,
  firstName: 'Léa',
  lastName: `Roux${userId}`,
  email: `lea${userId}@example.org`,
  phone: null,
  since: '2026-12-20T23:30:00.000Z',
})

enableAutoUnmount(afterEach)
beforeEach(() => vi.resetAllMocks())

async function mountPage() {
  setActivePinia(createPinia())
  useAuthStore().user = user('NATIONAL_ADMIN')
  const wrapper = mount(PageCandidacies, {
    global: { stubs: { RouterLink: RouterLinkStub } },
    attachTo: document.body,
  })
  await flushPromises()
  const click = async (selector: string) => {
    await wrapper.get(selector).trigger('click')
    await flushPromises()
  }
  const names = () => wrapper.findAll('h2').map((h) => h.text())
  return { wrapper, click, names }
}

describe('PageCandidacies (G2)', () => {
  it('lists the candidacies of all my networks, with the Paris date', async () => {
    pending.mockResolvedValue([candidacy(8), candidacy(8, 4)])
    const { wrapper, names } = await mountPage()
    expect(names()).toEqual(['Léa Roux8, Réseau 3', 'Léa Roux8, Réseau 4'])
    expect(wrapper.text()).toContain('Candidature du 21/12/2026')
  })

  it.each([
    ['Accepter', true, 'Léa Roux8 est maintenant acheteur du réseau « Réseau 3 ».'],
    ['Refuser', false, 'Candidature de Léa Roux8 au réseau « Réseau 3 » refusée.'],
  ])('%s: sends the answer, says it and keeps the focus', async (label, accept, text) => {
    pending.mockResolvedValue([candidacy(8), candidacy(9)])
    const { wrapper, click, names } = await mountPage()
    await click(`button[aria-label="${label} Léa Roux8, Réseau 3"]`)
    expect(answer).toHaveBeenCalledWith(3, 8, accept)
    expect(wrapper.get('[role=status]').text()).toBe(text)
    expect(names()).toEqual(['Léa Roux9, Réseau 3'])
    expect(document.activeElement?.tagName).toBe('H1')
  })

  it('removes a candidacy that is no longer pending, keeps it after another error', async () => {
    pending.mockResolvedValue([candidacy(8)])
    answer.mockRejectedValueOnce(axiosError(500)).mockRejectedValueOnce(axiosError(404))
    const { wrapper, click, names } = await mountPage()
    await click('button[aria-label^="Accepter"]')
    expect(wrapper.get('[role=alert]').text()).toContain('Réessayez')
    expect(names()).toHaveLength(1)
    await click('button[aria-label^="Accepter"]')
    expect(wrapper.get('[role=alert]').text()).toContain("n'est plus en attente")
    expect(names()).toHaveLength(0)
  })

  it('gives no button on my own candidacy', async () => {
    pending.mockResolvedValue([candidacy(1)])
    const { wrapper } = await mountPage()
    expect(wrapper.find('li button').exists()).toBe(false)
    expect(wrapper.text()).toContain('un autre responsable doit y répondre')
  })

  it('offers to retry when the list cannot be read', async () => {
    pending.mockRejectedValueOnce(axiosError(500)).mockResolvedValueOnce([])
    const { wrapper, click } = await mountPage()
    expect(wrapper.text()).not.toContain('Aucune candidature')
    await click('button')
    expect(wrapper.text()).toContain('Aucune candidature en attente.')
    expect(document.activeElement?.tagName).toBe('H1')
  })

  it('keeps the line and says so when the candidacy changes meanwhile', async () => {
    pending.mockResolvedValue([candidacy(8)])
    answer.mockRejectedValue(
      new AxiosError('x', '409', undefined, undefined, {
        status: 409,
        statusText: 'x',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: { code: 'CONCURRENT_CHANGE' },
      }),
    )
    const { wrapper, click, names } = await mountPage()
    await click('button[aria-label^="Refuser"]')
    expect(wrapper.get('[role=alert]').text()).toContain('a changé entre-temps')
    expect(names()).toHaveLength(1)
  })

  it('reads the next candidacies once the first full list has an answer', async () => {
    pending.mockResolvedValueOnce([candidacy(8), candidacy(9), candidacy(10)])
    pending.mockResolvedValueOnce([candidacy(900)])
    const { wrapper, names } = await mountPage()
    expect(wrapper.text()).toContain('Seules les 3 candidatures')
    for (let i = 0; i < 3; i++) {
      await wrapper.get('button[aria-label^="Accepter"]').trigger('click')
      await flushPromises()
    }
    expect(pending).toHaveBeenCalledTimes(2)
    expect(names()).toEqual(['Léa Roux900, Réseau 3'])
    expect(wrapper.text()).not.toContain('Seules les')
  })
})
