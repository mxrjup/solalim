import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { pageApi } from '@/modules/page/services/page.api'
import AppFooter from '@/layouts/AppFooter.vue'
import PageLegal from '../PageLegal.vue'
import PagePrivacy from '../PagePrivacy.vue'

const flags = vi.hoisted(() => ({ parityEnabled: false }))
vi.mock('@/config/features', () => flags)
vi.mock('@/modules/page/services/page.api', () => ({ pageApi: { get: vi.fn() } }))

const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/:p(.*)', component: { template: '<p/>' } }],
})
const open = (component: object) =>
  mount(component, { global: { plugins: [router] } })

beforeEach(() => vi.resetAllMocks())

describe.each([false, true])('legal notice and privacy, parity flag %s', (parity) => {
  beforeEach(() => {
    flags.parityEnabled = parity
  })

  it('always has the legal notice link in the footer, to a page that is never empty (V7)', async () => {
    vi.mocked(pageApi.get).mockRejectedValue(new Error('404'))
    const footer = open(AppFooter)
    expect(footer.find('a[href="/mentions-legales"]').text()).toBe('Mentions légales')

    const wrapper = open(PageLegal)
    await flushPromises()
    expect(wrapper.find('h1').text()).toBe('Mentions légales')
    // Default text: what the CIVAM must give is marked, nothing is invented.
    for (const title of ['Éditeur du site', 'Directeur de la publication', 'Hébergeur', 'Contact'])
      expect(wrapper.text()).toContain(title)
    expect(wrapper.findAll('.todo').length).toBeGreaterThanOrEqual(4)
  })

  it('says every privacy point, and the parity points only when the flag is on', () => {
    const text = open(PagePrivacy).text()
    for (const point of [
      'Responsable des données',
      'Effacer vos données',
      '12 mois',
      'cookie de session',
      'sauvegardes',
    ])
      expect(text).toContain(point)
    expect(text).not.toContain('indipensables')
    expect(text).not.toContain('désincrit')
    expect(text.includes("Fiche publique d'un producteur et annuaire")).toBe(parity)
    // What the code lets a referent write, and who the directory shows (#389).
    expect(text.includes("peut aussi écrire le texte, l'image et la position")).toBe(parity)
    expect(text.includes('régulateurs de son propre sous-groupe')).toBe(parity)
  })
})

describe('legal notice written by the national admin', () => {
  it('shows the written page when the parity flag is on and the page exists', async () => {
    flags.parityEnabled = true
    vi.mocked(pageApi.get).mockResolvedValue({
      slug: 'mentions-legales',
      title: 'Mentions légales du CIVAM',
      body: '<p>Éditeur : le CIVAM</p>',
      updatedAt: '2026-12-22T00:00:00Z',
    })
    const wrapper = open(PageLegal)
    await flushPromises()
    expect(pageApi.get).toHaveBeenCalledWith('mentions-legales')
    expect(wrapper.find('h1').text()).toBe('Mentions légales du CIVAM')
    expect(wrapper.text()).toContain('Éditeur : le CIVAM')
    expect(wrapper.find('.todo').exists()).toBe(false)
  })

  it('shows only the title while loading, then the default text if the call fails', async () => {
    flags.parityEnabled = true
    vi.mocked(pageApi.get).mockRejectedValue(new Error('500'))
    const wrapper = open(PageLegal)
    expect(wrapper.find('h1').text()).toBe('Mentions légales')
    expect(wrapper.find('.todo').exists()).toBe(false)
    await flushPromises()
    expect(wrapper.find('h1').text()).toBe('Mentions légales')
    expect(wrapper.find('.todo').exists()).toBe(true)
  })

  it('does not ask the API when the flag is off', async () => {
    flags.parityEnabled = false
    open(PageLegal)
    await flushPromises()
    expect(pageApi.get).not.toHaveBeenCalled()
  })
})
