import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { AxiosError, type AxiosResponse } from 'axios'
import { userApi } from '../services/user.api'
import UserActions from '../components/UserActions.vue'
import PageUserForm from '../views/PageUserForm.vue'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'

const flags = vi.hoisted(() => ({ parityEnabled: false }))
vi.mock('@/config/features', () => flags)
vi.mock('../services/user.api', () => ({
  userApi: {
    create: vi.fn(),
    get: vi.fn(),
    update: vi.fn(),
    regions: vi.fn(),
    networkOptions: vi.fn(),
  },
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

async function mountPage(me: AuthMeDto, path = '/comptes/nouveau') {
  setActivePinia(createPinia())
  useAuthStore().user = me
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/comptes/nouveau', component: PageUserForm },
      { path: '/comptes/:id', component: PageUserForm },
      { path: '/comptes', component: { template: '<p>liste</p>' } },
    ],
  })
  await router.push(path)
  const wrapper = mount(PageUserForm, { global: { plugins: [router] }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

async function fillNames(wrapper: Awaited<ReturnType<typeof mountPage>>) {
  const [first, last] = wrapper.findAll('input[type=text]')
  await first!.setValue('Léa')
  await last!.setValue('Roux')
  await wrapper.find('input[type=email]').setValue(' lea@example.org ')
}

describe('PageUserForm, create', () => {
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
    expect(wrapper.find('[role=alert]').text()).toBe(
      'Adresse e-mail : un compte utilise déjà cette adresse.',
    )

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

describe('PageUserForm, edit', () => {
  const referent = () => ({
    ...created().user,
    id: 7,
    memberships: [
      {
        networkId: 3,
        networkName: 'Réseau 3',
        roles: ['REFERENT' as const],
        subgroupId: null,
        validFrom: '2026-01-01T00:00:00.000Z',
      },
    ],
  })

  it('preloads the account and its referent networks, then sends only the changed name (#454)', async () => {
    vi.mocked(userApi.get).mockResolvedValue(referent())
    vi.mocked(userApi.update).mockResolvedValue({ ...referent(), firstName: 'Léna' })
    const wrapper = await mountPage(user('REGIONAL_ADMIN'), '/comptes/7')

    expect(wrapper.find('h1').text()).toBe('Modifier un compte')
    expect(wrapper.text()).toContain('Réseau 3')
    expect(wrapper.find('select').exists()).toBe(false)
    await wrapper.find('input[type=text]').setValue('Léna')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    // Undefined keys do not leave the browser (JSON).
    expect(userApi.update).toHaveBeenCalledWith(7, { firstName: 'Léna' })
    expect(wrapper.find('.saved').text()).toBe('Modifications enregistrées.')
  })

  it('sends the new list when a referent network is removed (#454)', async () => {
    const two = referent()
    two.memberships.push({ ...two.memberships[0]!, networkId: 4, networkName: 'Réseau 4' })
    vi.mocked(userApi.get).mockResolvedValue(two)
    vi.mocked(userApi.update).mockResolvedValue(referent())
    const wrapper = await mountPage(user('REGIONAL_ADMIN'), '/comptes/7')

    await wrapper.find('[aria-label="Réseaux choisis"] li:last-child button').trigger('click')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(userApi.update).toHaveBeenCalledWith(7, { referentNetworkIds: [3] })
  })

  it('sends the regions of a regional admin only when they change (#454)', async () => {
    const regional = { ...created('REGIONAL_ADMIN').user, id: 8, regions: [occitanie] }
    const bretagne = { ...occitanie, id: 6, code: '53', name: 'Bretagne' }
    vi.mocked(userApi.regions).mockResolvedValue([occitanie, bretagne])
    vi.mocked(userApi.get).mockResolvedValue(regional)
    vi.mocked(userApi.update).mockResolvedValue(regional)
    const wrapper = await mountPage(user('NATIONAL_ADMIN'), '/comptes/8')

    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(userApi.update).toHaveBeenLastCalledWith(8, {})

    await wrapper.findAll('fieldset input[type=checkbox]')[1]!.setValue(true)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(userApi.update).toHaveBeenLastCalledWith(8, { regionIds: [5, 6] })
  })

  it('shows and sends the phone of an account when editing, and removes it when emptied (parity)', async () => {
    flags.parityEnabled = true
    try {
      const other = { ...created().user, id: 7, phone: '06 12 34 56 78' }
      vi.mocked(userApi.get).mockResolvedValue(other)
      vi.mocked(userApi.update).mockResolvedValue({ ...other, phone: null })
      const wrapper = await mountPage(user('NATIONAL_ADMIN'), '/comptes/7')

      const field = wrapper
        .findAll('input')
        .find((i) => (i.element as HTMLInputElement).value === '06 12 34 56 78')!
      expect(wrapper.get(`label[for="${field.attributes('id')}"]`).text()).toContain('Téléphone')
      // Not touched, not sent: an old number would undo the one the member just wrote (#442).
      vi.mocked(userApi.update).mockResolvedValueOnce(other)
      await wrapper.find('form').trigger('submit')
      await flushPromises()
      expect(vi.mocked(userApi.update).mock.calls[0]![1]).not.toHaveProperty('phone')

      await field.setValue('  ')
      await wrapper.find('form').trigger('submit')
      await flushPromises()
      expect(vi.mocked(userApi.update).mock.calls[1]![1]).toMatchObject({ phone: null })

      // A creation never sends it: the back refuses unknown fields.
      const creation = await mountPage(user('NATIONAL_ADMIN'), '/comptes/nouveau')
      expect(creation.text()).not.toContain('Téléphone')
    } finally {
      flags.parityEnabled = false
    }
  })

  it('sends no old role nor phone after an account action read the account again (#442)', async () => {
    flags.parityEnabled = true
    try {
      const other = { ...created().user, id: 7, phone: '06 12 34 56 78' }
      vi.mocked(userApi.get).mockResolvedValue(other)
      vi.mocked(userApi.update).mockResolvedValue(other)
      const wrapper = await mountPage(user('NATIONAL_ADMIN'), '/comptes/7')
      // Meanwhile the member changed their number, and another admin their role.
      const fresh = { ...other, phone: '07 00 00 00 00', globalRole: 'NATIONAL_ADMIN' as const }
      wrapper.findComponent(UserActions).vm.$emit('changed', fresh)
      await wrapper.find('form').trigger('submit')
      await flushPromises()
      const sent = vi.mocked(userApi.update).mock.calls[0]![1]
      expect(sent).not.toHaveProperty('phone')
      expect(sent.globalRole).toBeUndefined()
    } finally {
      flags.parityEnabled = false
    }
  })

  it('has no phone field and sends none before the parity release', async () => {
    const other = { ...created().user, id: 7, phone: '06 12 34 56 78' }
    vi.mocked(userApi.get).mockResolvedValue(other)
    vi.mocked(userApi.update).mockResolvedValue(other)
    const wrapper = await mountPage(user('NATIONAL_ADMIN'), '/comptes/7')
    expect(wrapper.text()).not.toContain('Téléphone')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(vi.mocked(userApi.update).mock.calls[0]![1]).not.toHaveProperty('phone')
  })

  it('does not send the own role of a national admin, nor show the account actions', async () => {
    vi.mocked(userApi.get).mockResolvedValue({ ...created('NATIONAL_ADMIN').user, id: 1 })
    vi.mocked(userApi.update).mockResolvedValue({ ...created('NATIONAL_ADMIN').user, id: 1 })
    const wrapper = await mountPage(user('NATIONAL_ADMIN'), '/comptes/1')

    expect(wrapper.find('select').exists()).toBe(false)
    expect(wrapper.find('#actions-title').exists()).toBe(false)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(vi.mocked(userApi.update).mock.calls[0]![1]).toMatchObject({ globalRole: undefined })
  })

  it('says when the account is out of the perimeter', async () => {
    vi.mocked(userApi.get).mockRejectedValue(
      new AxiosError('nf', '404', undefined, undefined, {
        status: 404,
        data: {},
      } as AxiosResponse),
    )
    const wrapper = await mountPage(user('REGIONAL_ADMIN'), '/comptes/9')

    expect(wrapper.find('[role=alert]').text()).toBe(
      'Ce compte n’existe pas ou n’est pas dans votre périmètre.',
    )
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('sends the role of another account only when it changes, with its regions', async () => {
    const other = { ...created().user, id: 8 }
    vi.mocked(userApi.get).mockResolvedValue(other)
    vi.mocked(userApi.update).mockResolvedValue(other)
    const wrapper = await mountPage(user('NATIONAL_ADMIN'), '/comptes/8')

    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(vi.mocked(userApi.update).mock.calls[0]![1]).toMatchObject({ globalRole: undefined })

    await wrapper.find('select').setValue('REGIONAL_ADMIN')
    await wrapper.find('fieldset input[type=checkbox]').setValue(true)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(vi.mocked(userApi.update).mock.calls[1]![1]).toMatchObject({
      globalRole: 'REGIONAL_ADMIN',
      regionIds: [5],
    })
  })

  it('shows the error of the back in French', async () => {
    vi.mocked(userApi.get).mockResolvedValue(referent())
    vi.mocked(userApi.update).mockRejectedValue(
      new AxiosError('c', '409', undefined, undefined, {
        status: 409,
        data: { code: 'CONCURRENT_CHANGE' },
      } as AxiosResponse),
    )
    const wrapper = await mountPage(user('REGIONAL_ADMIN'), '/comptes/7')

    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('form [role=alert]').text()).toBe(
      'Le compte a changé entre-temps. Rechargez la page, puis réessayez.',
    )
  })
})
