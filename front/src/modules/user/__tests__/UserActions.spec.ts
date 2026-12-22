import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { AxiosError, type AxiosResponse } from 'axios'
import { userApi } from '../services/user.api'
import UserActions from '../components/UserActions.vue'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'
import type { UserDto } from '../types'

const flags = vi.hoisted(() => ({ parityEnabled: true }))
vi.mock('@/config/features', () => flags)
vi.mock('../services/user.api', () => ({
  userApi: { setActive: vi.fn(), resetPassword: vi.fn(), remove: vi.fn() },
}))

const target = (active = true): UserDto => ({
  ...user(),
  id: 7,
  firstName: 'Léa',
  lastName: 'Roux',
  active,
  createdAt: '2026-12-18T00:00:00.000Z',
  lastLoginAt: null,
  temporaryPasswordExpiresAt: null,
})

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  // jsdom has no modal dialog.
  HTMLDialogElement.prototype.showModal = vi.fn()
  HTMLDialogElement.prototype.close = vi.fn()
})

async function mountActions(me: AuthMeDto, account = target()) {
  setActivePinia(createPinia())
  useAuthStore().user = me
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/comptes/:id', component: { template: '<p>compte</p>' } },
      { path: '/comptes', component: { template: '<p>liste</p>' } },
    ],
  })
  await router.push('/comptes/7')
  const wrapper = mount(UserActions, {
    props: { user: account },
    global: { plugins: [router] },
    attachTo: document.body,
  })
  return { wrapper, router }
}

const button = (wrapper: Awaited<ReturnType<typeof mountActions>>['wrapper'], text: string) =>
  wrapper.findAll('button').find((b) => b.text() === text)!

describe('UserActions', () => {
  it('deactivates the account and says so', async () => {
    vi.mocked(userApi.setActive).mockResolvedValue(target(false))
    const { wrapper } = await mountActions(user('REGIONAL_ADMIN'))

    await button(wrapper, 'Désactiver le compte').trigger('click')
    await flushPromises()

    expect(userApi.setActive).toHaveBeenCalledWith(7, false)
    expect(wrapper.emitted('changed')![0]).toEqual([target(false)])
    expect(wrapper.find('[role=status]').text()).toBe('Compte de Léa Roux désactivé.')
  })

  it('explains why a regional admin cannot reactivate an account a national admin stopped', async () => {
    vi.mocked(userApi.setActive).mockRejectedValue(
      new AxiosError('f', '403', undefined, undefined, {
        status: 403,
        data: { code: 'FORBIDDEN' },
      } as AxiosResponse),
    )
    const { wrapper } = await mountActions(user('REGIONAL_ADMIN'), target(false))

    await button(wrapper, 'Réactiver le compte').trigger('click')
    await flushPromises()

    expect(wrapper.find('[role=alert]').text()).toBe(
      'Seul un admin national peut faire cette action sur ce compte.',
    )
  })

  it('shows the new temporary password once and moves the focus to it', async () => {
    vi.mocked(userApi.resetPassword).mockResolvedValue({
      temporaryPassword: 'abcdEFGH2345jkmn',
      temporaryPasswordExpiresAt: '2026-12-26T00:00:00.000Z',
    })
    const { wrapper } = await mountActions(user('REGIONAL_ADMIN'))

    await button(wrapper, 'Remettre un mot de passe temporaire').trigger('click')
    await flushPromises()

    expect(wrapper.find('.password').text()).toBe('abcdEFGH2345jkmn')
    expect(wrapper.text()).toContain('valable jusqu’au 26 décembre 2026')
    expect(wrapper.emitted('changed')![0]).toEqual([
      { ...target(), temporaryPasswordExpiresAt: '2026-12-26T00:00:00.000Z' },
    ])
    expect(document.activeElement?.textContent).toBe('Nouveau mot de passe de Léa Roux')
  })

  it('lets only a national admin delete, after the second confirmation', async () => {
    expect(
      (await mountActions(user('REGIONAL_ADMIN'))).wrapper.text(),
    ).not.toContain('Supprimer définitivement')

    vi.mocked(userApi.remove).mockResolvedValue()
    const { wrapper, router } = await mountActions(user('NATIONAL_ADMIN'))
    const [open, confirm] = wrapper
      .findAll('button')
      .filter((b) => b.text() === 'Supprimer définitivement')
    await open!.trigger('click')
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled()
    expect(wrapper.find('#delete-text').text()).toContain('Cette action est définitive')
    expect(confirm!.attributes('disabled')).toBeDefined()

    await wrapper.find('dialog input[type=checkbox]').setValue(true)
    await confirm!.trigger('click')
    await flushPromises()

    expect(userApi.remove).toHaveBeenCalledWith(7)
    expect(router.currentRoute.value.path).toBe('/comptes')
  })

  it('says why the last national admin cannot be stopped', async () => {
    vi.mocked(userApi.setActive).mockRejectedValue(
      new AxiosError('c', '409', undefined, undefined, {
        status: 409,
        data: { code: 'LAST_NATIONAL_ADMIN' },
      } as AxiosResponse),
    )
    const { wrapper } = await mountActions(user('NATIONAL_ADMIN'))

    await button(wrapper, 'Désactiver le compte').trigger('click')
    await flushPromises()

    expect(wrapper.find('[role=alert]').text()).toBe(
      'C’est le dernier admin national actif : ce compte doit rester.',
    )
  })

  it('lets a national admin see the site as the person (A6)', async () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    const { wrapper } = await mountActions(user('NATIONAL_ADMIN'))
    const impersonate = vi.spyOn(useAuthStore(), 'impersonate')
    impersonate.mockRejectedValueOnce(new Error('Ce compte est désactivé.'))
    const see = button(wrapper, 'Voir Solalim comme cette personne')
    await see.trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toBe('Ce compte est désactivé.')
    expect(assign).not.toHaveBeenCalled()

    impersonate.mockResolvedValueOnce()
    await see.trigger('click')
    await flushPromises()
    expect(impersonate).toHaveBeenLastCalledWith(7)
    expect(assign).toHaveBeenCalledWith('/')
    vi.unstubAllGlobals()
  })

  it('hides the support session until the parity release', async () => {
    flags.parityEnabled = false
    const { wrapper } = await mountActions(user('NATIONAL_ADMIN'))
    flags.parityEnabled = true
    expect(button(wrapper, 'Voir Solalim comme cette personne')).toBeUndefined()
  })

  it.each([
    ['a regional admin', user('REGIONAL_ADMIN'), target()],
    ['a national admin as target', user('NATIONAL_ADMIN'), { ...target(), globalRole: 'NATIONAL_ADMIN' as const }],
    ['a stopped account', user('NATIONAL_ADMIN'), target(false)],
    ['a temporary password', user('NATIONAL_ADMIN'), { ...target(), mustChangePassword: true }],
  ])('offers no support session for %s', async (_name, me, account) => {
    const { wrapper } = await mountActions(me, account)
    expect(button(wrapper, 'Voir Solalim comme cette personne')).toBeUndefined()
  })
})
