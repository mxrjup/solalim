import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { axiosError } from '@/modules/network/__tests__/fixtures'
import { createRouter } from '@/router/router'
import { authApi } from '../services/auth.api'
import { onSessionError } from '../services/session'
import { useAuthStore } from '../store'
import type { AuthMeDto } from '../types/AuthMeDto'
import PageLogin from '../views/PageLogin.vue'
import PageRegister from '../views/PageRegister.vue'
import PagePassword from '../views/PagePassword.vue'

vi.mock('@/config/features', () => ({ parityEnabled: true }))
vi.mock('../services/auth.api', () => ({
  authApi: {
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    me: vi.fn(),
    changePassword: vi.fn(),
  },
}))
const mockedApi = vi.mocked(authApi)

function me(mustChangePassword = false): AuthMeDto {
  return {
    id: 1,
    email: 'ana@example.org',
    firstName: 'Ana',
    lastName: 'Martin',
    globalRole: 'NONE',
    regions: [],
    memberships: [],
    mustChangePassword,
  }
}

async function mountAt(path: string, page: typeof PageLogin) {
  const router = createRouter()
  await router.push(path)
  await router.isReady()
  const wrapper = mount(page, { global: { plugins: [router] } })
  return { router, wrapper }
}

/** The first import of a lazy page can take more than 1 s (the default) on a busy machine. */
const LAZY_PAGE = { timeout: 4000 }

async function submit(wrapper: ReturnType<typeof mount>, values: string[]) {
  const inputs = wrapper.findAll('input')
  for (const [i, value] of values.entries()) await inputs[i]!.setValue(value)
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

describe('auth', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    mockedApi.me.mockRejectedValue(axiosError(401))
  })

  it('logs in and goes to the asked page', async () => {
    mockedApi.login.mockResolvedValue(me())
    const { router, wrapper } = await mountAt('/connexion?redirect=/network', PageLogin)

    await submit(wrapper, ['ana@example.org', 'un mot de passe'])

    expect(mockedApi.login).toHaveBeenCalledWith('ana@example.org', 'un mot de passe')
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/network'), LAZY_PAGE)
    expect(useAuthStore().user?.firstName).toBe('Ana')
  })

  const newAccount = ['Ana', 'Martin', 'ana@example.org', '', 'un mot de passe', 'un mot de passe']

  it('creates an account, then goes to the page asked before', async () => {
    mockedApi.register.mockResolvedValue(me())
    const login = await mountAt('/connexion?redirect=/network/3', PageLogin)
    const link = login.wrapper.find('.note a').attributes('href')!
    expect(link).toBe('/inscription?redirect=/network/3')
    const { router, wrapper } = await mountAt(link, PageRegister)

    await submit(wrapper, newAccount)

    expect(mockedApi.register).toHaveBeenCalledWith({
      firstName: 'Ana',
      lastName: 'Martin',
      email: 'ana@example.org',
      phone: '',
      password: 'un mot de passe',
    })
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/network/3'), LAZY_PAGE)
    expect(useAuthStore().user?.firstName).toBe('Ana')
  })

  it('refuses two different passwords at the sign-up, next to the field', async () => {
    const { wrapper } = await mountAt('/inscription', PageRegister)

    await submit(wrapper, [...newAccount.slice(0, 5), 'autre'])

    expect(mockedApi.register).not.toHaveBeenCalled()
    expect(wrapper.findAll('input')[5]!.attributes('aria-invalid')).toBe('true')
  })

  it.each([
    [409, { code: 'EMAIL_TAKEN' }, 'Adresse e-mail : un compte existe déjà avec cette adresse.', 2],
    [400, { message: ['phone must be a phone number'] }, 'Téléphone : format invalide.', 3],
    [400, { message: ['email must not contain spaces'] }, 'Adresse e-mail : format invalide.', 2],
    [
      400,
      { message: ['password must be different from the email'] },
      "Mot de passe : il doit être différent de l'adresse e-mail.",
      4,
    ],
  ])('explains the sign-up error %i %o next to its field', async (status, data, text, field) => {
    mockedApi.register.mockRejectedValue(
      Object.assign(axiosError(status), { response: { status, data } }),
    )
    const { wrapper } = await mountAt('/inscription', PageRegister)

    await submit(wrapper, newAccount)

    expect(wrapper.find('[role="alert"]').text()).toContain(text)
    expect(wrapper.findAll('input')[field]!.attributes('aria-invalid')).toBe('true')
  })

  it.each(['//evil.example', '/\\evil.example', 'https://evil.example'])(
    'never follows the redirect %s to another site',
    async (redirect) => {
      mockedApi.login.mockResolvedValue(me())
      const { router, wrapper } = await mountAt(
        `/connexion?redirect=${encodeURIComponent(redirect)}`,
        PageLogin,
      )

      await submit(wrapper, ['ana@example.org', 'un mot de passe'])

      await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/'))
    },
  )

  it('says when the temporary password has expired', async () => {
    mockedApi.login.mockRejectedValue(
      Object.assign(axiosError(401), {
        response: { status: 401, data: { code: 'TEMP_PASSWORD_EXPIRED' } },
      }),
    )
    const { wrapper } = await mountAt('/connexion', PageLogin)

    await submit(wrapper, ['ana@example.org', 'temporaire'])

    expect(wrapper.find('[role="alert"]').text()).toBe(
      'Votre mot de passe temporaire a expiré. Demandez-en un nouveau à un administrateur.',
    )
  })

  it('shows a French message for wrong credentials', async () => {
    mockedApi.login.mockRejectedValue(axiosError(401, 'Invalid credentials'))
    const { wrapper } = await mountAt('/connexion', PageLogin)

    await submit(wrapper, ['ana@example.org', 'faux'])

    expect(wrapper.find('[role="alert"]').text()).toBe('Adresse e-mail ou mot de passe incorrect.')
  })

  it('forces the password change after a login with a temporary password', async () => {
    mockedApi.login.mockResolvedValue(me(true))
    const { router, wrapper } = await mountAt('/connexion', PageLogin)

    await submit(wrapper, ['ana@example.org', 'temporaire'])
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/mot-de-passe'))

    await router.push('/network')
    expect(router.currentRoute.value.path).toBe('/mot-de-passe')
  })

  it('sends a visitor to the login page for the password page', async () => {
    const { router } = await mountAt('/mot-de-passe', PageLogin)

    expect(router.currentRoute.value.path).toBe('/connexion')
    expect(router.currentRoute.value.query.redirect).toBe('/mot-de-passe')
  })

  it('changes a temporary password, then offers the tour of the help page', async () => {
    mockedApi.me.mockResolvedValue(me(true))
    mockedApi.changePassword.mockResolvedValue()
    const { router, wrapper } = await mountAt('/mot-de-passe', PagePassword)

    await submit(wrapper, ['temporaire', 'nouveau mot de passe', 'nouveau mot de passe'])

    expect(mockedApi.changePassword).toHaveBeenCalledWith('temporaire', 'nouveau mot de passe')
    expect(wrapper.find('[role="status"]').text()).toContain('Votre mot de passe est changé.')
    expect(wrapper.find('a[href="/aide#decouvrir"]').text()).toBe("Découvrir l'application")
    await router.push('/network')
    expect(router.currentRoute.value.path).toBe('/network')
  })

  it('refuses two different new passwords without calling the API', async () => {
    mockedApi.me.mockResolvedValue(me())
    const { wrapper } = await mountAt('/mot-de-passe', PagePassword)

    await submit(wrapper, ['actuel', 'nouveau mot de passe', 'autre mot de passe'])

    expect(mockedApi.changePassword).not.toHaveBeenCalled()
    expect(wrapper.find('[role="alert"]').text()).toBe(
      'Les deux nouveaux mots de passe ne sont pas identiques.',
    )
  })

  it('shows the API error when the current password is wrong', async () => {
    mockedApi.me.mockResolvedValue(me())
    mockedApi.changePassword.mockRejectedValue(axiosError(400, ['currentPassword is incorrect']))
    const { wrapper } = await mountAt('/mot-de-passe', PagePassword)

    await submit(wrapper, ['faux', 'nouveau mot de passe', 'nouveau mot de passe'])

    expect(wrapper.find('[role="alert"]').text()).toBe('Mot de passe actuel : incorrect.')
    expect(useAuthStore().user?.mustChangePassword).toBe(false)
  })

  it('says to sign in again when the password was changed meanwhile (#453)', async () => {
    mockedApi.me.mockResolvedValue(me())
    mockedApi.changePassword.mockRejectedValue(
      Object.assign(axiosError(409), {
        response: { status: 409, data: { code: 'CONCURRENT_CHANGE' } },
      }),
    )
    const { wrapper } = await mountAt('/mot-de-passe', PagePassword)

    await submit(wrapper, ['actuel', 'nouveau mot de passe', 'nouveau mot de passe'])

    expect(wrapper.find('[role="alert"]').text()).toContain('Reconnectez-vous avec le nouveau.')
  })

  it('asks the session again on the next page when the server was down', async () => {
    mockedApi.me.mockRejectedValueOnce(axiosError(503)).mockResolvedValue(me())
    const store = useAuthStore()

    await Promise.all([store.fetchMe(), store.fetchMe()])
    expect(mockedApi.me).toHaveBeenCalledTimes(1)
    expect(store.isLoaded).toBe(false)

    await store.fetchMe()
    expect(store.isLoaded).toBe(true)
    expect(store.user?.firstName).toBe('Ana')
  })

  it('follows the session on every API answer', async () => {
    const router = createRouter()
    await router.push('/')
    const onError = onSessionError(router)
    const store = useAuthStore()
    store.user = me()
    const reject = (data: object, status: number) =>
      onError(Object.assign(axiosError(status), { response: { status, data } }))

    await expect(reject({ code: 'PASSWORD_CHANGE_REQUIRED' }, 403)).rejects.toBeTruthy()
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe('/mot-de-passe'))
    expect(store.user?.mustChangePassword).toBe(true)

    await expect(reject({}, 401)).rejects.toBeTruthy()
    expect(store.user).toBeNull()
  })

  it('logs out', async () => {
    mockedApi.logout.mockResolvedValue()
    const store = useAuthStore()
    store.user = me()

    await store.logout()

    expect(store.user).toBeNull()
  })
})
