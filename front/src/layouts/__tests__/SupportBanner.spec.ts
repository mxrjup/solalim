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
  authApi: { impersonate: vi.fn(), stopImpersonation: vi.fn() },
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
    const auth = useAuthStore()
    vi.mocked(authApi.impersonate).mockResolvedValue(helped)
    await auth.impersonate(7)
    vi.mocked(authApi.stopImpersonation)
      .mockRejectedValueOnce(axiosError(503))
      .mockResolvedValue(user('NATIONAL_ADMIN'))
    const { wrapper, router } = await open()
    expect(wrapper.text()).toContain('Léa Roux')

    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain('indisponible')

    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(auth.user?.globalRole).toBe('NATIONAL_ADMIN')
    expect(router.currentRoute.value.path).toBe('/comptes/7')
    expect(wrapper.find('section').exists()).toBe(false)
  })

  it('explains a refused write, before the message of the page', () => {
    const refused = axiosError(403)
    Object.assign(refused.response.data, { code: 'IMPERSONATION_READ_ONLY' })
    expect(apiErrorMessage(refused, 'x', { 403: 'autre' })).toBe(
      'Session de support : vous pouvez lire, mais rien changer.',
    )
  })
})
