import { describe, it, expect, vi } from 'vitest'

import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import App from '../App.vue'
import { createRouter } from '../router/router'
import { authApi } from '../modules/auth/services/auth.api'

vi.mock('../modules/auth/services/auth.api', () => ({
  authApi: { me: vi.fn(), logout: vi.fn() },
}))

describe('App', () => {
  it('renders the layout (header, main, footer) with the router', async () => {
    vi.mocked(authApi.me).mockRejectedValue(new Error('401'))
    const pinia = createPinia()
    setActivePinia(pinia)
    const router = createRouter()
    await router.push('/privacy')
    await router.isReady()

    const wrapper = mount(App, {
      global: {
        plugins: [router, pinia],
      },
    })
    await flushPromises()

    expect(wrapper.find('header').exists()).toBe(true)
    expect(wrapper.find('main').exists()).toBe(true)
    expect(wrapper.find('footer').exists()).toBe(true)
    expect(wrapper.find('a[href="/connexion"]').text()).toBe('Connexion')
  })
})
