import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { AxiosError, AxiosHeaders } from 'axios'
import { pageApi } from '../services/page.api'
import { slugOf } from '../slug'
import RichTextEditor from '@/modules/form/RichTextEditor.vue'
import PageContentEdit from '../views/PageContentEdit.vue'

vi.mock('../services/page.api', () => ({
  pageApi: { get: vi.fn(), save: vi.fn(), remove: vi.fn() },
}))

const httpError = (status: number, data: object = {}) =>
  new AxiosError('x', String(status), undefined, undefined, {
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data,
  })

const legal = { slug: 'mentions-legales', title: 'Mentions', body: '<p>Bio</p>', updatedAt: '' }

let mounted: VueWrapper | undefined

async function open(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/nouvelle-page', component: PageContentEdit },
      { path: '/pages/:slug/modifier', component: PageContentEdit },
      { path: '/:p(.*)', component: { template: '<p/>' } },
    ],
  })
  await router.push(path)
  const wrapper = mount(PageContentEdit, { global: { plugins: [router] }, attachTo: document.body })
  mounted = wrapper
  await flushPromises()
  return { wrapper, router }
}

afterEach(() => mounted?.unmount())

beforeEach(() => {
  vi.resetAllMocks()
  // jsdom has no <dialog> methods.
  HTMLDialogElement.prototype.showModal = vi.fn()
  HTMLDialogElement.prototype.close = vi.fn()
})

describe('slugOf', () => {
  it.each([
    ['Lancez votre réseau !', 'lancez-votre-reseau'],
    ['  L’œuvre — 2027 ', 'l-oeuvre-2027'],
    ['!!!', ''],
    ['a'.repeat(79) + ' b', 'a'.repeat(79)],
  ])('%s', (title, slug) => expect(slugOf(title)).toBe(slug))
})

describe('PageContentEdit', () => {
  it('changes a page and goes back to it', async () => {
    vi.mocked(pageApi.get).mockResolvedValue(legal)
    const { wrapper, router } = await open('/pages/mentions-legales/modifier')

    expect(wrapper.find('[role=textbox]').text()).toBe('Bio')
    await wrapper.find('input').setValue('Mentions légales')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(pageApi.save).toHaveBeenCalledWith('mentions-legales', {
      title: 'Mentions légales',
      body: '<p>Bio</p>',
    })
    expect(router.currentRoute.value.path).toBe('/pages/mentions-legales')
  })

  it('opens an empty form for a page the site links to but nobody wrote', async () => {
    vi.mocked(pageApi.get).mockRejectedValue(httpError(404))
    const { wrapper } = await open('/pages/mentions-legales/modifier')

    expect(wrapper.find('input').element.value).toBe('Mentions légales')
    expect(wrapper.find('.delete').exists()).toBe(false)
  })

  it('shows no form when the text could not be read: saving would erase it', async () => {
    vi.mocked(pageApi.get).mockRejectedValue(httpError(500))
    const { wrapper } = await open('/pages/accueil/modifier')

    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('[role=alert]').text()).toContain('Impossible de charger la page')
  })

  it('creates a page at the address of its title', async () => {
    vi.mocked(pageApi.get).mockRejectedValue(httpError(404))
    const { wrapper, router } = await open('/nouvelle-page')
    await wrapper.find('input').setValue('Lancez votre réseau !')
    wrapper.findComponent(RichTextEditor).vm.$emit('update:modelValue', '<p>Bio</p>')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(pageApi.save).toHaveBeenCalledWith('lancez-votre-reseau', {
      title: 'Lancez votre réseau !',
      body: '<p>Bio</p>',
    })
    expect(router.currentRoute.value.path).toBe('/pages/lancez-votre-reseau')
  })

  it.each([
    ['Accueil', "Modifier le texte d'accueil"],
    ['Mentions légales', 'Modifier les mentions légales'],
  ])('refuses the reserved title « %s », even while nobody wrote it (#440)', async (title, way) => {
    vi.mocked(pageApi.get).mockRejectedValue(httpError(404))
    const { wrapper } = await open('/nouvelle-page')
    await wrapper.find('input').setValue(title)
    wrapper.findComponent(RichTextEditor).vm.$emit('update:modelValue', '<p>Bio</p>')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(pageApi.save).not.toHaveBeenCalled()
    expect(wrapper.find('.field-error').text()).toContain(way)
  })

  it('shows the home text to its author after the save', async () => {
    vi.mocked(pageApi.get).mockResolvedValue({ ...legal, slug: 'accueil' })
    const { wrapper, router } = await open('/pages/accueil/modifier')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/pages/accueil')
  })

  it('never replaces another page when it creates one', async () => {
    vi.mocked(pageApi.get).mockResolvedValue({ ...legal, slug: 'lancer', title: 'Lancer' })
    const { wrapper } = await open('/nouvelle-page')
    await wrapper.find('input').setValue('Lancer')
    wrapper.findComponent(RichTextEditor).vm.$emit('update:modelValue', '<p>Bio</p>')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(pageApi.save).not.toHaveBeenCalled()
    expect(wrapper.find('[role=alert]').text()).toContain('une page a déjà ce titre')
  })

  it.each(['', '<h2></h2><p> </p>'])('refuses an empty text (%s)', async (body) => {
    vi.mocked(pageApi.get).mockRejectedValue(httpError(404))
    const { wrapper } = await open('/pages/accueil/modifier')
    wrapper.findComponent(RichTextEditor).vm.$emit('update:modelValue', body)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(pageApi.save).not.toHaveBeenCalled()
    expect(wrapper.find('[role=alert]').text()).toBe('Texte : champ obligatoire.')
    expect(wrapper.find('[role=textbox]').attributes('aria-invalid')).toBe('true')
  })

  it('writes a link with its address when no text is selected, and refuses a wrong one', async () => {
    vi.mocked(pageApi.get).mockResolvedValue(legal)
    const { wrapper } = await open('/pages/mentions-legales/modifier')
    const click = (name: string) =>
      wrapper
        .findAll('button')
        .find((b) => b.text() === name)!
        .trigger('click')
    await click('Lien')
    await wrapper.findAll('input')[1]!.setValue('javascript:alert(1)')
    await click('Appliquer le lien')
    expect(wrapper.text()).toContain("Cette adresse n'est pas valide.")
    expect(wrapper.find('[role=textbox] a').exists()).toBe(false)

    await wrapper.findAll('input')[1]!.setValue('www.civam.org')
    await click('Appliquer le lien')
    const link = wrapper.find('[role=textbox] a')
    expect(link.text()).toBe('www.civam.org')
    expect(link.attributes('href')).toBe('https://www.civam.org')
  })

  it('links an error of the text to the text field', async () => {
    vi.mocked(pageApi.get).mockResolvedValue(legal)
    vi.mocked(pageApi.save).mockRejectedValue(
      httpError(400, { message: ['body must be shorter than or equal to 20000 characters'] }),
    )
    const { wrapper } = await open('/pages/mentions-legales/modifier')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    const field = wrapper.find('[role=textbox]')
    expect(field.attributes('aria-invalid')).toBe('true')
    const errorId = field.attributes('aria-describedby')!.split(' ')[1]!
    expect(document.getElementById(errorId)?.textContent).toBe('Texte : 20000 caractères au plus.')
  })

  it('deletes after a confirmation', async () => {
    vi.mocked(pageApi.get).mockResolvedValue(legal)
    const { wrapper, router } = await open('/pages/mentions-legales/modifier')
    await wrapper.find('.delete').trigger('click')
    expect(pageApi.remove).not.toHaveBeenCalled()
    await wrapper.findAll('dialog button')[1]!.trigger('click')
    await flushPromises()

    expect(pageApi.remove).toHaveBeenCalledWith('mentions-legales')
    expect(router.currentRoute.value.path).toBe('/pages')
  })
})
