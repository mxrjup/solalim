import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { userApi } from '../services/user.api'
import PageUserCreate from '../views/PageUserCreate.vue'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'

vi.mock('../services/user.api', () => ({
  userApi: { create: vi.fn(), regions: vi.fn(), networkOptions: vi.fn() },
}))

const occitanie = { id: 5, code: '76', name: 'Occitanie', open: true, openedAt: null }
const created = (globalRole: AuthMeDto['globalRole'] = 'NONE') => ({
  user: {
    ...user(globalRole),
    firstName: 'Léa',
    lastName: 'Roux',
    active: true,
    createdAt: '2026-12-18T00:00:00.000Z',
    lastLoginAt: null,
    temporaryPasswordExpiresAt: '2026-12-25T00:00:00.000Z',
  },
  temporaryPassword: 'abcdEFGH2345jkmn',
})

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
  vi.mocked(userApi.regions).mockResolvedValue([occitanie])
})
afterEach(() => vi.useRealTimers())

async function mountPage(me: AuthMeDto) {
  setActivePinia(createPinia())
  useAuthStore().user = me
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/comptes/nouveau', component: PageUserCreate },
      { path: '/comptes', component: { template: '<p>liste</p>' } },
    ],
  })
  await router.push('/comptes/nouveau')
  const wrapper = mount(PageUserCreate, { global: { plugins: [router] }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

async function fillNames(wrapper: Awaited<ReturnType<typeof mountPage>>) {
  const [first, last] = wrapper.findAll('input[type=text]')
  await first!.setValue('Léa')
  await last!.setValue('Roux')
  await wrapper.find('input[type=email]').setValue(' lea@example.org ')
}

describe('PageUserCreate', () => {
  it('lets a national admin create a regional admin, then shows the password once', async () => {
    vi.mocked(userApi.create).mockResolvedValue(created('REGIONAL_ADMIN'))
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
    const wrapper = await mountPage(user('NATIONAL_ADMIN'))

    await fillNames(wrapper)
    await wrapper.find('select').setValue('REGIONAL_ADMIN')
    await wrapper.find('fieldset input[type=checkbox]').setValue(true)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(userApi.create).toHaveBeenCalledWith({
      firstName: 'Léa',
      lastName: 'Roux',
      email: 'lea@example.org',
      globalRole: 'REGIONAL_ADMIN',
      regionIds: [5],
      referentNetworkIds: [],
    })
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('.password').text()).toBe('abcdEFGH2345jkmn')
    await vi.runAllTimersAsync()
    expect(document.activeElement).toBe(wrapper.find('#result-title').element)

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Copier le mot de passe')!
      .trigger('click')
    await flushPromises()
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('abcdEFGH2345jkmn')
    expect(wrapper.find('.result [role=status]').text()).toBe('Mot de passe copié.')
  })

  it('lets a regional admin create a referent of a network found by name, without role or region', async () => {
    vi.mocked(userApi.networkOptions).mockResolvedValue([
      {
        id: 7,
        name: 'Panier du Lez',
        commune: { name: 'Montpellier', region: { name: 'Occitanie' } },
      },
    ])
    vi.mocked(userApi.create).mockResolvedValue(created())
    const wrapper = await mountPage({ ...user('REGIONAL_ADMIN'), regions: [occitanie] })
    expect(wrapper.find('select').exists()).toBe(false)
    expect(userApi.regions).not.toHaveBeenCalled()

    await fillNames(wrapper)
    await wrapper.find('input[type=search]').setValue('pan')
    await vi.advanceTimersByTimeAsync(300)
    await flushPromises()
    expect(userApi.networkOptions).toHaveBeenCalledWith('pan')
    expect(wrapper.find('.network-picker [role=status]').text()).toBe('1 réseau trouvé.')
    await wrapper.find('ul button').trigger('click')
    expect(wrapper.find('[aria-label="Réseaux choisis"]').text()).toContain(
      'Panier du Lez (Montpellier, Occitanie)',
    )

    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(userApi.create).toHaveBeenCalledWith(
      expect.objectContaining({
        globalRole: undefined,
        regionIds: undefined,
        referentNetworkIds: [7],
      }),
    )
  })

  it('searches the networks on Enter instead of sending the form', async () => {
    vi.mocked(userApi.networkOptions).mockResolvedValue([])
    const wrapper = await mountPage(user('NATIONAL_ADMIN'))
    await wrapper.find('input[type=search]').trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(userApi.networkOptions).toHaveBeenCalledWith('')
    expect(userApi.create).not.toHaveBeenCalled()
  })

  it('shows French errors: address taken, regions missing', async () => {
    const error = (message: string | string[], code?: string) =>
      Object.assign(new Error('Request failed'), {
        isAxiosError: true,
        response: { status: code ? 409 : 400, data: { message, code } },
      })
    const wrapper = await mountPage(user('NATIONAL_ADMIN'))
    await fillNames(wrapper)

    vi.mocked(userApi.create).mockRejectedValueOnce(
      error('A user with this email already exists', 'EMAIL_TAKEN'),
    )
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toBe('Un compte utilise déjà cette adresse e-mail.')

    vi.mocked(userApi.create).mockRejectedValueOnce(
      error(['regionIds should not be empty for a regional admin']),
    )
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toBe(
      'Régions : choisissez au moins une région pour un admin régional.',
    )
  })

  it('asks for a region or a network before sending', async () => {
    const regional = await mountPage({ ...user('REGIONAL_ADMIN'), regions: [occitanie] })
    await fillNames(regional)
    await regional.find('form').trigger('submit')
    await flushPromises()
    expect(regional.find('[role=alert]').text()).toBe('Réseaux : choisissez au moins un réseau.')
    regional.unmount()

    const national = await mountPage(user('NATIONAL_ADMIN'))
    await fillNames(national)
    await national.find('select').setValue('REGIONAL_ADMIN')
    await national.find('form').trigger('submit')
    await flushPromises()
    expect(national.find('[role=alert]').text()).toBe('Régions : choisissez au moins une région.')
    expect(userApi.create).not.toHaveBeenCalled()
  })
})
