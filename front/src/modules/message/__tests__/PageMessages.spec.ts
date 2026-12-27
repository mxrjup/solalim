import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'
import { axiosError, montpellier, network } from '@/modules/network/__tests__/fixtures'
import { networkApi } from '@/modules/network/services/network.api'
import { messageApi } from '../services/message.api'
import type { MessageDto } from '../types'
import PageMessages from '../views/PageMessages.vue'

vi.mock('@/modules/network/services/network.api', () => ({ networkApi: { getOne: vi.fn() } }))
vi.mock('../services/message.api', () => ({
  MESSAGE_LIMIT: 100,
  messageApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
}))

const message = (id: number, extra: Partial<MessageDto> = {}): MessageDto => ({
  id,
  networkId: 2,
  title: `Titre ${id}`,
  text: 'Retrait jeudi',
  authorId: 1,
  // 23:30 UTC on the 1st is already the 2nd in Paris.
  createdAt: '2026-12-01T23:30:00.000Z',
  updatedAt: '2026-12-01T23:30:00.000Z',
  ...extra,
})

let mounted: VueWrapper | undefined
async function open(path: string, who: AuthMeDto) {
  useAuthStore().user = who
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/messages', component: PageMessages },
      { path: '/network/:id/messages', component: PageMessages },
      { path: '/:p(.*)', component: { template: '<p/>' } },
    ],
  })
  await router.push(path)
  const wrapper = mount(
    { template: '<RouterView />' },
    {
      global: { plugins: [router] },
      attachTo: document.body,
    },
  )
  mounted = wrapper
  await flushPromises()
  const button = (text: string) => wrapper.findAll('button').find((b) => b.text() === text)!
  const write = async (title: string, text: string) => {
    await wrapper.find('form input').setValue(title)
    await wrapper.find('form textarea').setValue(text)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
  }
  return { wrapper, router, button, write }
}
const changeable = (wrapper: VueWrapper) =>
  wrapper.findAll('[aria-label^="Modifier "]').map((b) => b.attributes('aria-label'))

const producer = user('NONE', [{ networkId: 2, roles: ['PRODUCER'] }])
const buyer = user('NONE', [{ networkId: 2, roles: ['BUYER'] }])

afterEach(() => mounted?.unmount())
beforeEach(() => {
  setActivePinia(createPinia())
  vi.resetAllMocks()
  // jsdom has no <dialog> methods.
  HTMLDialogElement.prototype.showModal = vi.fn()
  HTMLDialogElement.prototype.close = vi.fn()
  vi.mocked(networkApi.getOne).mockResolvedValue({ ...network(2), commune: montpellier })
  vi.mocked(messageApi.list).mockResolvedValue([])
})

describe('PageMessages', () => {
  it('lists the messages of my networks and to everybody, as plain text', async () => {
    vi.mocked(messageApi.list).mockResolvedValue([
      message(1, { text: '<b>gras</b>' }),
      message(2, { networkId: null }),
    ])
    const { wrapper } = await open('/messages', buyer)

    expect(messageApi.list).toHaveBeenCalledWith(undefined)
    expect(wrapper.findAll('.facts').map((f) => f.text())).toEqual([
      'Réseau 2 · 2 décembre 2026',
      'À tout le monde · 2 décembre 2026',
    ])
    expect(wrapper.find('.text').text()).toBe('<b>gras</b>')
    // A buyer only reads, even a message they wrote as a producer before.
    expect(wrapper.find('form').exists()).toBe(false)
    expect(changeable(wrapper)).toEqual([])
    expect(wrapper.text()).not.toContain('Écrire à un réseau')
  })

  it('lets a producer write in the network and change their own messages only (P7)', async () => {
    vi.mocked(messageApi.list).mockResolvedValue([
      message(1),
      message(3, { authorId: 9 }),
      message(4, { networkId: null }),
    ])
    vi.mocked(messageApi.create).mockResolvedValue(message(5, { title: 'Nouveau' }))
    const { wrapper, write } = await open('/network/2/messages', producer)

    expect(messageApi.list).toHaveBeenCalledWith(2)
    expect(changeable(wrapper)).toEqual(['Modifier Titre 1'])
    await write(' Nouveau ', ' Retrait vendredi ')

    expect(messageApi.create).toHaveBeenCalledWith(2, {
      title: 'Nouveau',
      text: 'Retrait vendredi',
    })
    expect(wrapper.findAll('h3').map((h) => h.text())[0]).toBe('Nouveau')
    expect(wrapper.find('[role=status]').text()).toBe('Message publié.')
    expect(wrapper.find<HTMLInputElement>('form input').element.value).toBe('')
    expect(document.activeElement?.textContent).toBe('Messages publiés')
  })

  it('lets a referent and an admin of the region change any message of the network (G15)', async () => {
    vi.mocked(messageApi.list).mockResolvedValue([message(3, { authorId: 9 })])
    const region = (code: string) => ({
      ...user('REGIONAL_ADMIN'),
      regions: [{ id: 1, code, name: 'x', open: true, openedAt: null }],
    })
    const referent = user('NONE', [{ networkId: 2, roles: ['REFERENT'] }])
    for (const [who, may] of [
      [referent, true],
      [region(montpellier.region.code), true],
      [region('11'), false],
    ] as const) {
      const { wrapper } = await open('/network/2/messages', who)
      expect(changeable(wrapper)).toHaveLength(may ? 1 : 0)
      expect(wrapper.find('form').exists()).toBe(may)
      wrapper.unmount()
    }
    // On « Messages » the region of a network is unknown: the admin of the region only reads.
    const { wrapper } = await open('/messages', region(montpellier.region.code))
    expect(wrapper.findAll('h3')).toHaveLength(1)
    expect(changeable(wrapper)).toEqual([])
  })

  it('keeps the messages to everybody for the national admin (A5)', async () => {
    vi.mocked(messageApi.create).mockResolvedValue(message(6, { networkId: null }))
    const { wrapper, write } = await open('/messages', user('NATIONAL_ADMIN'))
    expect(wrapper.find('form h2').text()).toBe('Écrire à tout le monde')
    await write('Fermeture', 'Lundi')
    expect(messageApi.create).toHaveBeenCalledWith(null, { title: 'Fermeture', text: 'Lundi' })
    expect(changeable(wrapper)).toEqual(['Modifier Titre 6'])
  })

  it('edits a message, and gives the focus back after « Annuler »', async () => {
    vi.mocked(messageApi.list).mockResolvedValue([message(1), message(2)])
    vi.mocked(messageApi.update).mockResolvedValue(message(1, { title: 'Corrigé' }))
    const { wrapper, button, write } = await open('/network/2/messages', producer)

    await wrapper.find('#modifier-1').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(wrapper.find('form input').element)
    expect(wrapper.find<HTMLTextAreaElement>('textarea').element.value).toBe('Retrait jeudi')
    await button('Annuler').trigger('click')
    await flushPromises()
    expect(document.activeElement?.id).toBe('modifier-1')

    await wrapper.find('#modifier-1').trigger('click')
    await write('Corrigé', 'Retrait jeudi')
    expect(messageApi.update).toHaveBeenCalledWith(1, { title: 'Corrigé', text: 'Retrait jeudi' })
    expect(wrapper.findAll('h3').map((h) => h.text())).toEqual(['Corrigé', 'Titre 2'])
  })

  it('gives the draft of a new message back after « Annuler » and after a change (#441)', async () => {
    vi.mocked(messageApi.list).mockResolvedValue([message(1), message(2)])
    vi.mocked(messageApi.update).mockResolvedValue(message(2, { title: 'Corrigé' }))
    const { wrapper, button, write } = await open('/network/2/messages', user('NATIONAL_ADMIN'))
    const values = () => [
      wrapper.find<HTMLInputElement>('form input').element.value,
      wrapper.find<HTMLTextAreaElement>('form textarea').element.value,
    ]
    await wrapper.find('form input').setValue('Brouillon')
    await wrapper.find('form textarea').setValue('À finir')
    await wrapper.find('#modifier-1').trigger('click')
    // From one message to another: the draft is still the new message.
    await wrapper.find('#modifier-2').trigger('click')
    expect(values()[0]).toBe('Titre 2')
    await button('Annuler').trigger('click')
    expect(values()).toEqual(['Brouillon', 'À finir'])

    await wrapper.find('#modifier-2').trigger('click')
    await write('Corrigé', 'Retrait jeudi')
    expect(values()).toEqual(['Brouillon', 'À finir'])

    // Published: nothing comes back.
    vi.mocked(messageApi.create).mockResolvedValue(message(3))
    await write('Brouillon', 'Fini')
    expect(values()).toEqual(['', ''])
  })

  it('keeps the form of a call in progress, so that its error shows', async () => {
    vi.mocked(messageApi.list).mockResolvedValue([message(1), message(2)])
    let fail!: (e: unknown) => void
    vi.mocked(messageApi.update).mockReturnValue(new Promise((_, reject) => (fail = reject)))
    const { wrapper, button, write } = await open('/network/2/messages', producer)
    await wrapper.find('#modifier-1').trigger('click')
    await write('Lent', 'Lent')
    expect(wrapper.find('#modifier-2').attributes('aria-disabled')).toBe('true')
    expect(button('Annuler').attributes('aria-disabled')).toBe('true')
    await wrapper.find('#modifier-2').trigger('click')
    await button('Annuler').trigger('click')
    fail(axiosError(500))
    await flushPromises()
    expect(wrapper.find('form [role=alert]').text()).toContain("n'a pas pu être enregistré")
    expect(wrapper.find<HTMLTextAreaElement>('textarea').element.value).toBe('Lent')
    expect(button('Annuler').attributes('aria-disabled')).toBe('false')
  })

  it('refuses spaces only, under each field, and keeps the text after an API error', async () => {
    const { wrapper, write } = await open('/network/2/messages', producer)
    await write(' ', ' ')
    expect(messageApi.create).not.toHaveBeenCalled()
    expect(wrapper.findAll('.field-error').map((e) => e.text())).toEqual([
      'Titre : champ obligatoire.',
      'Texte : champ obligatoire.',
    ])
    vi.mocked(messageApi.create).mockRejectedValue(
      axiosError(400, ['text must be shorter than or equal to 280 characters']),
    )
    await write('Long', 'Très long')
    expect(wrapper.find('.field-error').text()).toBe('Texte : 280 caractères au plus.')
    expect(wrapper.find('textarea').attributes('aria-invalid')).toBe('true')
    expect(wrapper.find<HTMLTextAreaElement>('textarea').element.value).toBe('Très long')
  })

  it('deletes after the confirmation, and keeps the message when it fails', async () => {
    vi.mocked(messageApi.list).mockResolvedValue([message(1), message(2)])
    vi.mocked(messageApi.remove).mockRejectedValueOnce(axiosError(500)).mockResolvedValue()
    const { wrapper, button } = await open('/network/2/messages', producer)
    const remove = async () => {
      await wrapper.find('[aria-label="Supprimer Titre 1"]').trigger('click')
      await button('Supprimer définitivement').trigger('click')
      await flushPromises()
    }
    await remove()
    expect(wrapper.find('[role=alert]').text()).toContain("n'a pas pu être supprimé")
    expect(wrapper.findAll('h3')).toHaveLength(2)
    await remove()
    expect(messageApi.remove).toHaveBeenLastCalledWith(1)
    expect(wrapper.findAll('h3').map((h) => h.text())).toEqual(['Titre 2'])
    expect(wrapper.find('[role=status]').text()).toBe('Message « Titre 1 » supprimé.')
  })

  it('takes a message that is gone out of the list, and keeps the text being written', async () => {
    vi.mocked(messageApi.list).mockResolvedValue([message(1), message(2)])
    vi.mocked(messageApi.remove).mockRejectedValue(axiosError(404))
    vi.mocked(messageApi.update).mockRejectedValue(axiosError(404))
    const { wrapper, button, write } = await open('/network/2/messages', producer)

    await wrapper.find('[aria-label="Supprimer Titre 1"]').trigger('click')
    await button('Supprimer définitivement').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain("n'existe plus")
    expect(wrapper.findAll('h3').map((h) => h.text())).toEqual(['Titre 2'])
    expect(document.activeElement?.textContent).toBe('Messages publiés')

    await wrapper.find('#modifier-2').trigger('click')
    await write('Tard', 'Trop tard')
    expect(wrapper.find('form [role=alert]').text()).toContain("n'existe plus")
    expect(wrapper.text()).toContain('Aucun message.')
    expect(wrapper.find<HTMLTextAreaElement>('textarea').element.value).toBe('Trop tard')
    await button('Annuler').trigger('click')
    await flushPromises()
    expect(document.activeElement?.textContent).toBe('Messages publiés')
  })

  it('says when older messages are left out', async () => {
    const list = Array.from({ length: 100 }, (_, i) => message(i + 1))
    vi.mocked(messageApi.list).mockResolvedValueOnce(list.slice(1)).mockResolvedValueOnce(list)
    for (const shown of [false, true]) {
      const { wrapper } = await open('/messages', buyer)
      expect(wrapper.text().includes('seulement les messages les plus récents')).toBe(shown)
      wrapper.unmount()
    }
  })

  it('reads the network again when the link goes from one page to the other', async () => {
    const { wrapper, router } = await open('/messages', producer)
    await wrapper.find('a[href="/network/2/messages"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/network/2/messages')
    expect(messageApi.list).toHaveBeenLastCalledWith(2)
    expect(wrapper.find('form h2').text()).toBe('Écrire un message')
  })

  it('keeps a late answer out of the page opened meanwhile, and old errors out of a new form', async () => {
    let answer!: (m: MessageDto) => void
    vi.mocked(messageApi.create).mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const { wrapper, router, write } = await open('/network/2/messages', producer)
    await write('Lent', 'Lent')
    await router.push('/messages')
    await flushPromises()
    answer(message(8))
    await flushPromises()
    expect(wrapper.find('[role=status]').text()).toBe('')
    expect(wrapper.text()).toContain('Aucun message.')

    vi.mocked(messageApi.list).mockResolvedValue([message(1)])
    await router.push('/network/2/messages')
    await flushPromises()
    await write(' ', ' ')
    expect(wrapper.find('.field-error').exists()).toBe(true)
    await wrapper.find('#modifier-1').trigger('click')
    expect(wrapper.find('.field-error').exists()).toBe(false)
  })

  it('says why the messages cannot be read, and tries again', async () => {
    vi.mocked(messageApi.list).mockRejectedValueOnce(axiosError(403))
    const { wrapper, button } = await open('/network/2/messages', user())
    expect(wrapper.find('[role=alert]').text()).toContain('Seuls les membres')
    expect(wrapper.text()).not.toContain('Aucun message.')
    await button('Réessayer').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Aucun message.')
  })
})
