import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { AxiosError, AxiosHeaders } from 'axios'
import { pageApi } from '../services/page.api'
import PageContent from '../views/PageContent.vue'
import PageContentList from '../views/PageContentList.vue'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import PageHome from '@/views/PageHome.vue'

const flags = vi.hoisted(() => ({ parityEnabled: true }))
vi.mock('@/config/features', () => flags)
vi.mock('../services/page.api', () => ({ pageApi: { list: vi.fn(), get: vi.fn() } }))

const httpError = (status: number) =>
  new AxiosError('x', String(status), undefined, undefined, {
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: {},
  })

const page = (slug: string, title: string) => ({
  slug,
  title,
  body: '<h2>Éditeur</h2><p>Le <strong>CIVAM</strong></p>',
  updatedAt: '2026-12-22T00:00:00Z',
})

async function open(component: object, path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/pages/:slug', component: PageContent },
      { path: '/:p(.*)', component: { template: '<p/>' } },
    ],
  })
  await router.push(path)
  const wrapper = mount(component, { global: { plugins: [router] } })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.resetAllMocks()
  flags.parityEnabled = true
  setActivePinia(createPinia())
})

describe('PageContent', () => {
  it('shows the title and the text, and names the browser tab', async () => {
    vi.mocked(pageApi.get).mockResolvedValue(page('mentions-legales', 'Mentions légales'))
    const wrapper = await open(PageContent, '/pages/mentions-legales')

    expect(pageApi.get).toHaveBeenCalledWith('mentions-legales')
    expect(wrapper.find('h1').text()).toBe('Mentions légales')
    expect(wrapper.find('strong').text()).toBe('CIVAM')
    expect(document.title).toBe('Mentions légales, Solalim')
  })

  it.each([
    [404, "Cette page n'est pas encore publiée."],
    [400, "Cette page n'existe pas."],
    [500, 'Impossible de charger la page. Réessayez.'],
  ])('explains a %i in French', async (status, text) => {
    vi.mocked(pageApi.get).mockRejectedValue(httpError(status))
    const wrapper = await open(PageContent, '/pages/x')

    expect(wrapper.text()).toContain(text)
    expect(wrapper.find('a[href="/pages"]').exists()).toBe(true)
  })
})

describe('Editing links (A9)', () => {
  it.each([
    ['NATIONAL_ADMIN', true],
    ['REGIONAL_ADMIN', false],
  ] as const)('%s: %s', async (role, seen) => {
    useAuthStore().user = user(role)
    vi.mocked(pageApi.list).mockResolvedValue([])
    vi.mocked(pageApi.get).mockRejectedValue(httpError(404))
    const list = await open(PageContentList, '/pages')
    const missing = await open(PageContent, '/pages/mentions-legales')

    expect(list.find('a[href="/nouvelle-page"]').exists()).toBe(seen)
    expect(list.find('a[href="/pages/accueil/modifier"]').exists()).toBe(seen)
    expect(list.find('a[href="/pages/mentions-legales/modifier"]').exists()).toBe(seen)
    expect(missing.find('a[href="/pages/mentions-legales/modifier"]').exists()).toBe(seen)
  })
})

describe('PageContentList', () => {
  it('lists the pages, searches, and sends the home text to the home page', async () => {
    vi.mocked(pageApi.list).mockResolvedValue([page('accueil', 'Bienvenue'), page('lancer', 'Go')])
    const wrapper = await open(PageContentList, '/pages')

    expect(pageApi.list).toHaveBeenLastCalledWith(undefined)
    expect(wrapper.find('[role=status]').text()).toBe('2 pages')
    expect(wrapper.findAll('li a').map((a) => a.attributes('href'))).toEqual(['/', '/pages/lancer'])

    vi.mocked(pageApi.list).mockResolvedValue([])
    await wrapper.find('input').setValue(' civam ')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(pageApi.list).toHaveBeenLastCalledWith('civam')
    expect(wrapper.find('[role=status]').text()).toBe('Aucune page')
  })

  it('sends someone signed in to the home text itself: their home page shows networks (#440)', async () => {
    useAuthStore().user = user()
    vi.mocked(pageApi.list).mockResolvedValue([page('accueil', 'Bienvenue')])
    const wrapper = await open(PageContentList, '/pages')
    expect(wrapper.find('li a').attributes('href')).toBe('/pages/accueil')
  })

  it('drops the answer of an older search', async () => {
    let answerFirst!: (found: ReturnType<typeof page>[]) => void
    vi.mocked(pageApi.list).mockReturnValueOnce(new Promise((done) => (answerFirst = done)))
    const wrapper = await open(PageContentList, '/pages')
    vi.mocked(pageApi.list).mockResolvedValue([page('new', 'Nouveau')])
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    answerFirst([page('old', 'Ancien')])
    await flushPromises()

    expect(wrapper.findAll('li').map((l) => l.text())).toEqual(['Nouveau'])
  })

  it('shows a failure, not an empty list', async () => {
    vi.mocked(pageApi.list).mockRejectedValue(httpError(500))
    const wrapper = await open(PageContentList, '/pages')

    expect(wrapper.find('[role=alert]').text()).toContain('Impossible de charger les pages')
    expect(wrapper.text()).not.toContain('Aucune page')
  })
})

describe('PageHome', () => {
  it('shows the edited home text', async () => {
    vi.mocked(pageApi.get).mockResolvedValue(page('accueil', 'Bonjour'))
    const wrapper = await open(PageHome, '/')

    expect(pageApi.get).toHaveBeenCalledWith('accueil')
    expect(wrapper.find('h2').text()).toBe('Bonjour')
    expect(wrapper.text()).not.toContain('Bienvenue !')
  })

  it('keeps the built-in text when there is none', async () => {
    vi.mocked(pageApi.get).mockRejectedValue(httpError(404))
    const wrapper = await open(PageHome, '/')

    expect(wrapper.find('h2').text()).toBe('Bienvenue !')
    expect(wrapper.find('.waiting').exists()).toBe(false)
  })

  it('does not call the API while the parity flag is off', async () => {
    flags.parityEnabled = false
    const wrapper = await open(PageHome, '/')

    expect(pageApi.get).not.toHaveBeenCalled()
    expect(wrapper.find('.waiting').exists()).toBe(false)
  })
})
