import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { AxiosError, type AxiosResponse } from 'axios'
import { axiosError } from '@/modules/network/__tests__/fixtures'
import { createRouter } from '@/router/router'
import { authApi } from '../services/auth.api'
import PagePasswordForgotten from '../views/PagePasswordForgotten.vue'
import PagePasswordReset from '../views/PagePasswordReset.vue'

vi.mock('@/config/features', () => ({ parityEnabled: true }))
vi.mock('../services/auth.api', () => ({
  authApi: { me: vi.fn(), forgotPassword: vi.fn(), resetPassword: vi.fn() },
}))
const mockedApi = vi.mocked(authApi)
const TOKEN = 'a'.repeat(43)

async function open(path: string, page: typeof PagePasswordReset | typeof PagePasswordForgotten) {
  const router = createRouter()
  await router.push(path)
  const wrapper = mount(page, { attachTo: document.body, global: { plugins: [router] } })
  return { router, wrapper }
}

async function submit(wrapper: ReturnType<typeof mount>, ...values: string[]) {
  const inputs = wrapper.findAll('input')
  for (const [i, value] of values.entries()) await inputs[i]!.setValue(value)
  await wrapper.find('form').trigger('submit')
  await flushPromises()
}

describe('forgotten password (V6)', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    setActivePinia(createPinia())
    vi.resetAllMocks()
    mockedApi.me.mockRejectedValue(axiosError(401))
  })

  it('asks for a link and never says if the account exists', async () => {
    const { wrapper } = await open('/mot-de-passe-oublie', PagePasswordForgotten)
    mockedApi.forgotPassword.mockRejectedValueOnce(axiosError(429))
    await submit(wrapper, 'ana@example.org')
    expect(wrapper.find('[role=alert]').text()).toContain("Trop d'essais")
    await submit(wrapper, 'ana@example.org')
    expect(mockedApi.forgotPassword).toHaveBeenLastCalledWith('ana@example.org')
    expect(wrapper.find('form').exists()).toBe(false)
    const status = wrapper.find('[role=status]')
    expect(status.text()).toContain('Si un compte actif a cette adresse')
    expect(document.activeElement).toBe(status.element)
  })

  it('takes the token out of the address, checks both passwords, then saves', async () => {
    const { wrapper } = await open(`/password/reset#token=${TOKEN}`, PagePasswordReset)
    await flushPromises()
    expect(location.href).not.toContain(TOKEN)
    // The router writes this state back in the history when the visitor leaves.
    expect(JSON.stringify(history.state)).not.toContain(TOKEN)
    await submit(wrapper, 'nouveau-passe-12', 'autre-passe-1234')
    expect(wrapper.find('[role=alert]').text()).toContain('sont différents')
    expect(mockedApi.resetPassword).not.toHaveBeenCalled()
    await submit(wrapper, 'nouveau-passe-12', 'nouveau-passe-12')
    expect(mockedApi.resetPassword).toHaveBeenCalledExactlyOnceWith(TOKEN, 'nouveau-passe-12')
    expect(wrapper.find('form').exists()).toBe(false)
    expect(document.activeElement?.textContent).toContain('Votre mot de passe est changé')
    expect(wrapper.find('a').attributes('href')).toBe('/connexion')
  })

  it('offers a new link when this one is refused, and takes a second link in the same tab', async () => {
    const { router, wrapper } = await open(`/password/reset#token=${TOKEN}`, PagePasswordReset)
    mockedApi.resetPassword.mockRejectedValue(
      new AxiosError('', '', undefined, undefined, {
        status: 400,
        data: { code: 'RESET_LINK_INVALID' },
      } as AxiosResponse),
    )
    await submit(wrapper, 'nouveau-passe-12', 'nouveau-passe-12')
    expect(document.activeElement?.textContent).toContain('Ce lien ne marche pas')
    expect(wrapper.find('a').attributes('href')).toBe('/mot-de-passe-oublie')
    for (const letter of ['b', 'b']) {
      await router.push(`/password/reset#token=${letter.repeat(43)}`)
      await flushPromises()
      expect(wrapper.find('form').exists()).toBe(true)
      expect(router.currentRoute.value.hash).toBe('')
    }
  })

  it.each(['', '#token=court'])(
    'explains a link cut by the mail software (« %s »)',
    async (hash) => {
      const { wrapper } = await open(`/password/reset${hash}`, PagePasswordReset)
      expect(wrapper.find('form').exists()).toBe(false)
      await flushPromises()
      const status = wrapper.find('[role=status]')
      expect(status.text()).toContain('Ce lien ne marche pas')
      expect(document.activeElement).toBe(status.element)
    },
  )
})
