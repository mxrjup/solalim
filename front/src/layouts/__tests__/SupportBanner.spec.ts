import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { apiErrorMessage } from '@/config/axios'
import { user } from '@/modules/auth/__tests__/fixtures'
import { authApi } from '@/modules/auth/services/auth.api'
import { useAuthStore } from '@/modules/auth/store'
import { axiosError } from '@/modules/network/__tests__/fixtures'
import SupportBanner from '../SupportBanner.vue'

vi.mock('@/modules/auth/services/auth.api', () => ({
  authApi: { stopImpersonation: vi.fn() },
}))

const helped = {
  ...user(),
  id: 7,
  firstName: 'Léa',
  lastName: 'Roux',
  impersonatedBy: { id: 1, firstName: 'Ana', lastName: 'Martin' },
}

async function open() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:p(.*)', component: { template: '<p/>' } }],
  })
  await router.push('/network')
  return { router, wrapper: mount(SupportBanner, { global: { plugins: [router] } }) }
}

beforeEach(() => {
  setActivePinia(createPinia())
  vi.resetAllMocks()
})

describe('SupportBanner', () => {
  it('is hidden in a normal session', async () => {
    useAuthStore().user = user()
    expect((await open()).wrapper.find('section').exists()).toBe(false)
  })

  it('shows who is helped, then gives the admin their account back', async () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    useAuthStore().user = helped
    vi.mocked(authApi.stopImpersonation).mockRejectedValueOnce(axiosError(503)).mockResolvedValue()
    const { wrapper } = await open()
    expect(wrapper.text()).toContain('Léa Roux')

    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain('indisponible')

    await wrapper.find('button').trigger('click')
    await flushPromises()
    // The whole site loads again: no data of the helped account stays.
    expect(assign).toHaveBeenCalledWith('/comptes/7')
    vi.unstubAllGlobals()
  })

  it('goes to the login page when the hour is over', async () => {
    const auth = useAuthStore()
    auth.user = helped
    vi.mocked(authApi.stopImpersonation).mockImplementation(async () => {
      auth.user = null // done by the interceptor of session.ts on a 401
      throw axiosError(401)
    })
    const { wrapper, router } = await open()
    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/connexion')
  })

  it('explains a refused write, before the message of the page', () => {
    const refused = axiosError(403)
    Object.assign(refused.response.data, { code: 'IMPERSONATION_READ_ONLY' })
    expect(apiErrorMessage(refused, 'x', { 403: 'autre' })).toBe(
      'Session de support : vous pouvez lire, mais pas modifier.',
    )
  })
})
