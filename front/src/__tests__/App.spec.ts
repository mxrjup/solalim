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

  it.each(['/', '/network', '/privacy'])(
    'shows the help button on %s, outside the menu',
    async (path) => {
      const router = createRouter()
      await router.push(path)
      await router.isReady()
      const wrapper = mount(App, { global: { plugins: [router, createPinia()] } })
      await flushPromises()

      const help = wrapper.find('header > a[href="/aide"]')
      expect(help.text()).toBe('Aide')
    },
  )

  it('opens the help page with its guided tour link', async () => {
    const router = createRouter()
    await router.push('/')
    await router.isReady()
    const wrapper = mount(App, { global: { plugins: [router, createPinia()] } })
    await wrapper.find('header > a[href="/aide"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/aide')
    expect(wrapper.find('h1').text()).toBe('Aide')
    expect(wrapper.find('a[href="#decouvrir"]').text()).toBe("Découvrir l'application")
    expect(wrapper.find('#compte-titre').text()).toBe('Se connecter, changer son mot de passe')
  })

  it('marks the current page in the menu and shows the partner logos', async () => {
    const router = createRouter()
    await router.push('/network')
    await router.isReady()
    const wrapper = mount(App, { global: { plugins: [router, createPinia()] } })
    await flushPromises()

    const current = wrapper.findAll('nav a[aria-current="page"]')
    expect(current.map((a) => a.text())).toEqual(['Réseaux'])
    expect(wrapper.findAll('footer img').map((i) => i.attributes('alt'))).toEqual([
      'Réseau CIVAM',
      'Région Occitanie',
      'Toulouse Métropole',
      'Fondation Banque Populaire Occitane',
    ])
  })
})
