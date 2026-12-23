import { describe, it, expect, vi } from 'vitest'

import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import App from '../App.vue'
import { createRouter } from '../router/router'
import { authApi } from '../modules/auth/services/auth.api'
import { user } from '../modules/auth/__tests__/fixtures'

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

  it('starts with a skip link that moves the focus to the main content (RGAA 12.7)', async () => {
    const router = createRouter()
    await router.push('/privacy')
    await router.isReady()
    const wrapper = mount(App, {
      global: { plugins: [router, createPinia()] },
      attachTo: document.body,
    })
    await flushPromises()

    // First focusable element of the page, and it leads to <main>.
    const first = wrapper.find('a, button, input, select, textarea, [tabindex="0"]')
    expect(first.text()).toBe('Aller au contenu')
    expect(first.attributes('href')).toBe('#contenu')
    const main = wrapper.get('main')
    expect(main.attributes('id')).toBe('contenu')

    await first.trigger('click')
    expect(document.activeElement).toBe(main.element)
    // The router stays where it was.
    expect(router.currentRoute.value.path).toBe('/privacy')
    wrapper.unmount()
  })

  it('shows the password link and the logout button to a logged-in account', async () => {
    vi.mocked(authApi.me).mockResolvedValue(user())
    const pinia = createPinia()
    setActivePinia(pinia)
    const router = createRouter()
    await router.push('/')
    await router.isReady()
    const wrapper = mount(App, { global: { plugins: [router, pinia] } })
    await flushPromises()

    expect(wrapper.find('a[href="/connexion"]').exists()).toBe(false)
    expect(wrapper.find('nav a[href="/mot-de-passe"]').text()).toBe('Mon mot de passe')
    expect(wrapper.find('nav button.logout').text()).toBe('Déconnexion')
  })

  it.each(['/', '/network', '/privacy', '/eco-conception'])(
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
