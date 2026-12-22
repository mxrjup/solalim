import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { AxiosError, AxiosHeaders } from 'axios'
import NetworkMembership from '../components/NetworkMembership.vue'
import { candidacyApi } from '../services/candidacy.api'
import { authApi } from '@/modules/auth/services/auth.api'
import { useAuthStore } from '@/modules/auth/store'
import { user } from '@/modules/auth/__tests__/fixtures'
import type { MembershipRole } from '@/modules/auth/types/AuthMeDto'

vi.mock('../services/candidacy.api', () => ({
  candidacyApi: { apply: vi.fn(), cancel: vi.fn(), leave: vi.fn() },
}))
vi.mock('@/modules/auth/services/auth.api', () => ({ authApi: { me: vi.fn() } }))

const me = (roles?: MembershipRole[]) => user('NONE', roles ? [{ networkId: 3, roles }] : [])
const apiError = (status: number, code?: string) =>
  new AxiosError('x', String(status), undefined, undefined, {
    status,
    statusText: 'x',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { code },
  })

// jsdom has no modal dialog.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false
  }
})
afterAll(() => {
  const proto = HTMLDialogElement.prototype as Partial<HTMLDialogElement>
  delete proto.showModal
  delete proto.close
})
enableAutoUnmount(afterEach)
beforeEach(() => vi.resetAllMocks())

function mountFor(account: ReturnType<typeof me> | null) {
  setActivePinia(createPinia())
  useAuthStore().user = account
  if (!vi.mocked(authApi.me).getMockImplementation() && account)
    vi.mocked(authApi.me).mockResolvedValue(account)
  const wrapper = mount(NetworkMembership, {
    props: { networkId: 3 },
    global: { stubs: { RouterLink: RouterLinkStub } },
    attachTo: document.body,
  })
  const labels = () =>
    wrapper
      .findAll('button')
      .filter((b) => !b.element.closest('dialog'))
      .map((b) => b.text())
  const click = async (text: string) => {
    await wrapper
      .findAll('button')
      .find((b) => b.text() === text)!
      .trigger('click')
    await flushPromises()
  }
  return { wrapper, labels, click }
}

describe('NetworkMembership', () => {
  it('sends a visitor to the login page, then back to the network', () => {
    const { wrapper, labels } = mountFor(null)
    expect(wrapper.getComponent(RouterLinkStub).props('to')).toBe('/connexion?redirect=/network/3')
    expect(labels()).toEqual([])
  })

  it.each<[MembershipRole[] | undefined, string, string[]]>([
    [undefined, "Vous n'êtes pas membre", ['Rejoindre le réseau']],
    [['REFERENT'], "vous n'êtes pas acheteur", ['Rejoindre le réseau']],
    [['CANDIDATE'], 'Votre candidature est en attente', ['Annuler ma candidature']],
    [['BUYER'], 'Vous êtes membre', ['Quitter le réseau']],
    [['REGULATOR'], "vous n'êtes pas acheteur", ['Rejoindre le réseau', 'Quitter le réseau']],
  ])('shows the status and the actions for the roles %j', (roles, text, buttons) => {
    const { wrapper, labels } = mountFor(me(roles))
    expect(wrapper.text()).toContain(text)
    expect(labels()).toEqual(buttons)
  })

  it('applies, then reads the new status and moves the focus to the title', async () => {
    vi.mocked(candidacyApi.apply).mockResolvedValue('CANDIDATE')
    vi.mocked(authApi.me).mockResolvedValue(me(['CANDIDATE']))
    const { wrapper, labels, click } = mountFor(me())
    await click('Rejoindre le réseau')
    expect(candidacyApi.apply).toHaveBeenCalledWith(3)
    expect(wrapper.get('[role=status]').text()).toBe('Candidature envoyée.')
    expect(labels()).toEqual(['Annuler ma candidature'])
    expect(document.activeElement?.id).toBe('adhesion-titre')
  })

  it('says when the network accepts at once', async () => {
    vi.mocked(candidacyApi.apply).mockResolvedValue('MEMBER')
    vi.mocked(authApi.me).mockResolvedValue(me(['BUYER']))
    const { wrapper, click } = mountFor(me())
    await click('Rejoindre le réseau')
    expect(wrapper.get('[role=status]').text()).toBe('Vous avez rejoint le réseau.')
  })

  it('refreshes the status when a manager answered meanwhile', async () => {
    vi.mocked(candidacyApi.cancel).mockRejectedValue(apiError(404))
    vi.mocked(authApi.me).mockResolvedValue(me(['BUYER']))
    const { wrapper, labels, click } = mountFor(me(['CANDIDATE']))
    await click('Annuler ma candidature')
    expect(wrapper.get('[role=alert]').text()).toBe("Votre candidature n'est plus en attente.")
    expect(labels()).toEqual(['Quitter le réseau'])
  })

  it('reads the status again when the page opens', async () => {
    vi.mocked(authApi.me).mockResolvedValue(me(['BUYER']))
    const { labels } = mountFor(me(['CANDIDATE']))
    await flushPromises()
    expect(labels()).toEqual(['Quitter le réseau'])
  })

  it.each([
    ['ALREADY_MEMBER', 'Vous êtes déjà membre de ce réseau.'],
    ['CONCURRENT_CHANGE', 'Votre statut a changé entre-temps. Réessayez.'],
  ])('explains the 409 %s', async (code, text) => {
    vi.mocked(candidacyApi.apply).mockRejectedValue(apiError(409, code))
    vi.mocked(authApi.me).mockResolvedValue(me())
    const { wrapper, click } = mountFor(me())
    await click('Rejoindre le réseau')
    expect(wrapper.get('[role=alert]').text()).toBe(text)
  })

  it('ignores a second click while the first one is being sent', async () => {
    vi.mocked(candidacyApi.apply).mockReturnValue(new Promise(() => undefined))
    vi.mocked(authApi.me).mockResolvedValue(me())
    const { click } = mountFor(me())
    await click('Rejoindre le réseau')
    await click('Rejoindre le réseau')
    expect(candidacyApi.apply).toHaveBeenCalledTimes(1)
  })

  it('leaves only after the confirmation', async () => {
    const { wrapper, labels, click } = mountFor(me(['BUYER']))
    vi.mocked(authApi.me).mockResolvedValue(me(['BUYER']))
    await click('Quitter le réseau')
    await click('Rester')
    expect(wrapper.get('dialog').element.open).toBe(false)
    expect(candidacyApi.leave).not.toHaveBeenCalled()
    await click('Quitter le réseau')
    vi.mocked(authApi.me).mockResolvedValue(me())
    await click('Confirmer le départ')
    expect(candidacyApi.leave).toHaveBeenCalledWith(3)
    expect(wrapper.get('[role=status]').text()).toBe('Vous avez quitté le réseau.')
    expect(labels()).toEqual(['Rejoindre le réseau'])
  })

  it('keeps the session when the new status cannot be read', async () => {
    vi.mocked(candidacyApi.apply).mockResolvedValue('CANDIDATE')
    vi.mocked(authApi.me).mockRejectedValue(new Error('network'))
    const { wrapper, click } = mountFor(me())
    await click('Rejoindre le réseau')
    expect(useAuthStore().user).not.toBeNull()
    expect(wrapper.get('[role=alert]').text()).toContain('Rechargez la page')
  })
})
