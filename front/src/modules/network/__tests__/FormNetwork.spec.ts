import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { networkApi } from '../services/network.api'
import FormNetwork from '../components/FormNetwork.vue'
import RichTextEditor from '@/modules/form/RichTextEditor.vue'
import { montpellier, network } from './fixtures'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'
import type { NetworkResponseDto } from '../types/NetworkResponseDto'

vi.mock('../services/network.api', () => ({
  networkApi: { create: vi.fn(), update: vi.fn(), searchCommunes: vi.fn() },
}))

const paris = {
  code: '75056',
  name: 'Paris',
  department: '75',
  region: { code: '11', name: 'Île-de-France' },
}

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

async function mountForm(me: AuthMeDto, shown?: NetworkResponseDto) {
  setActivePinia(createPinia())
  useAuthStore().user = me
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<p>départ</p>' } },
      { path: '/network', component: { template: '<p>liste</p>' } },
    ],
  })
  await router.push('/')
  const wrapper = mount(FormNetwork, {
    props: { network: shown },
    global: { plugins: [router] },
    attachTo: document.body,
  })
  return { wrapper, router }
}

/** Types in the commune field and waits for the delayed search. */
async function search(wrapper: Awaited<ReturnType<typeof mountForm>>['wrapper'], q: string) {
  await wrapper.find('input[type=search]').setValue(q)
  await vi.advanceTimersByTimeAsync(300)
  await flushPromises()
}

const sent = (call: unknown) => Object.fromEntries(call as FormData)

describe('FormNetwork', () => {
  it('searches a commune, reads out the results and sends its INSEE code', async () => {
    vi.mocked(networkApi.searchCommunes).mockResolvedValue([montpellier, paris])
    vi.mocked(networkApi.create).mockResolvedValue(network(1))
    const { wrapper, router } = await mountForm(user('NATIONAL_ADMIN'))

    await wrapper.find('input[type=search]').setValue('m')
    expect(wrapper.find('[role=status]').text()).toBe('Tapez au moins 2 caractères.')
    await search(wrapper, 'mont')
    expect(networkApi.searchCommunes).toHaveBeenCalledTimes(1)
    expect(networkApi.searchCommunes).toHaveBeenCalledWith('mont')
    expect(wrapper.find('[role=status]').text()).toBe(
      '2 communes trouvées. Choisissez-la dans la liste.',
    )

    await wrapper.find('ul button').trigger('click')
    expect(wrapper.find('ul').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.find('input[type=search]').element)
    expect(wrapper.find('.chosen').text()).toBe(
      'Commune choisie : Montpellier (34172), département 34, Occitanie',
    )

    await wrapper.find('input[type=text]').setValue('Réseau neuf')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(sent(vi.mocked(networkApi.create).mock.calls[0]![0])).toEqual({
      name: 'Réseau neuf',
      shortDescription: '',
      description: '',
      visible: 'true',
      active: 'true',
      communeCode: '34172',
    })
    expect(router.currentRoute.value.path).toBe('/network')
  })

  it('sends the long description as the HTML of the rich text editor', async () => {
    vi.mocked(networkApi.update).mockResolvedValue(network(3))
    const { wrapper } = await mountForm(user('NATIONAL_ADMIN'), {
      ...network(3),
      commune: montpellier,
    })
    wrapper
      .findComponent(RichTextEditor)
      .vm.$emit('update:modelValue', '<p>Nos <em>paniers</em></p>')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(sent(vi.mocked(networkApi.update).mock.calls[0]![1]).description).toBe(
      '<p>Nos <em>paniers</em></p>',
    )
  })

  it('refuses a creation without commune', async () => {
    const { wrapper } = await mountForm(user('NATIONAL_ADMIN'))
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toBe(
      'Commune : champ obligatoire. Choisissez-la dans la liste.',
    )
    expect(networkApi.create).not.toHaveBeenCalled()
  })

  it('offers a regional admin the communes of their regions only', async () => {
    vi.mocked(networkApi.searchCommunes).mockResolvedValue([montpellier, paris])
    const regional = {
      ...user('REGIONAL_ADMIN'),
      regions: [{ id: 1, code: '76', name: 'Occitanie', open: true, openedAt: null }],
    }
    const { wrapper } = await mountForm(regional)
    await search(wrapper, 'pa')
    expect(wrapper.findAll('ul button').map((b) => b.text())).toEqual([
      'Montpellier (34172), département 34, Occitanie',
    ])
  })

  it('lets a referent edit without moving the network, and keeps an unchanged commune unsent', async () => {
    vi.mocked(networkApi.update).mockResolvedValue(network(3))
    const shown = { ...network(3), commune: montpellier, visible: false }
    const { wrapper } = await mountForm(
      user('NONE', [{ networkId: 3, roles: ['REFERENT'] }]),
      shown,
    )
    expect(wrapper.find('input[type=search]').exists()).toBe(false)
    expect(wrapper.find('.commune').text()).toContain('Montpellier (34172), Occitanie')
    // A referent may hide the network but not switch it off (A3): only « Visible » is offered.
    expect(wrapper.find('.switches').text()).toContain('Visible')
    expect(wrapper.find('.switches').text()).not.toContain('Actif')

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    const data = sent(vi.mocked(networkApi.update).mock.calls[0]![1])
    expect(data).not.toHaveProperty('communeCode')
    // Not shown, not sent: an admin may have changed it meanwhile (#432).
    expect(data).not.toHaveProperty('active')
    expect(data).toMatchObject({ visible: 'false' })
  })

  describe('position (#384)', () => {
    const positionField = (wrapper: Awaited<ReturnType<typeof mountForm>>['wrapper']) =>
      wrapper
        .findAll('.form-element')
        .find((e) => e.find('label').exists() && e.find('label').text().startsWith('Position'))!
        .find('input')
    const typePosition = async (
      wrapper: Awaited<ReturnType<typeof mountForm>>['wrapper'],
      text: string,
    ) => {
      await positionField(wrapper).setValue(text)
      await wrapper.find('form').trigger('submit')
      await flushPromises()
    }
    const shown = (latitude: number | null) => ({
      ...network(3),
      commune: montpellier,
      latitude,
      longitude: latitude === null ? null : 3.87,
    })
    const updated = () => sent(vi.mocked(networkApi.update).mock.calls[0]![1])

    it('shows the saved position, and sends nothing about it when it is not touched', async () => {
      vi.mocked(networkApi.update).mockResolvedValue(network(3))
      const { wrapper } = await mountForm(user('NATIONAL_ADMIN'), shown(43.61))
      expect(positionField(wrapper).element.value).toBe('43.61, 3.87')
      await wrapper.find('form').trigger('submit')
      await flushPromises()
      expect(updated()).not.toHaveProperty('latitude')
      expect(updated()).not.toHaveProperty('plusCode')
      expect(updated()).not.toHaveProperty('resetPosition')
    })

    it('sends a Plus Code or two numbers, and resets when the field is emptied', async () => {
      vi.mocked(networkApi.update).mockResolvedValue(network(3))
      const first = await mountForm(user('NATIONAL_ADMIN'), shown(null))
      await typePosition(first.wrapper, '8FW4V75V+8Q')
      expect(updated()).toMatchObject({ plusCode: '8FW4V75V+8Q' })

      vi.mocked(networkApi.update).mockClear()
      const second = await mountForm(user('NATIONAL_ADMIN'), shown(null))
      await typePosition(second.wrapper, '43.6119, 3.8772')
      expect(updated()).toMatchObject({ latitude: '43.6119', longitude: '3.8772' })

      vi.mocked(networkApi.update).mockClear()
      const third = await mountForm(user('NATIONAL_ADMIN'), shown(43.61))
      await typePosition(third.wrapper, '')
      expect(updated()).toMatchObject({ resetPosition: 'true' })
      expect(updated()).not.toHaveProperty('latitude')
    })

    it('asks for the centre of the commune when the field stays empty on a network without position', async () => {
      vi.mocked(networkApi.update).mockResolvedValue(network(3))
      const { wrapper } = await mountForm(user('NATIONAL_ADMIN'), shown(null))
      await wrapper.find('form').trigger('submit')
      await flushPromises()
      expect(updated()).toMatchObject({ resetPosition: 'true' })
    })

    it('saves what the field shows after a change of commune (#431)', async () => {
      vi.mocked(networkApi.searchCommunes).mockResolvedValue([montpellier, paris])
      vi.mocked(networkApi.update).mockResolvedValue(network(3))
      const { wrapper } = await mountForm(user('NATIONAL_ADMIN'), shown(43.61))
      const choose = async (index: number) => {
        await search(wrapper, 'commune')
        await wrapper.findAll('.commune-search ul button')[index]!.trigger('click')
      }
      const note = () => wrapper.find('.position-note').text()
      await choose(1)
      expect(positionField(wrapper).element.value).toBe('')
      expect(note()).toContain('au centre de Paris')
      expect(note()).toContain('43.61, 3.87')

      // The commune of before: its position comes back.
      await choose(0)
      expect(positionField(wrapper).element.value).toBe('43.61, 3.87')
      expect(note()).toBe('')

      // Emptied by hand: it stays empty, also after another commune.
      await positionField(wrapper).setValue('')
      await choose(1)
      expect(note()).toContain('au centre de Paris')
      await choose(0)
      expect(positionField(wrapper).element.value).toBe('')

      await choose(1)
      await wrapper.find('form').trigger('submit')
      await flushPromises()
      expect(updated()).toMatchObject({ communeCode: '75056', resetPosition: 'true' })
    })

    it('keeps the old position in the new commune when it is typed again (#431)', async () => {
      vi.mocked(networkApi.searchCommunes).mockResolvedValue([paris])
      vi.mocked(networkApi.update).mockResolvedValue(network(3))
      const { wrapper } = await mountForm(user('NATIONAL_ADMIN'), shown(43.61))
      await search(wrapper, 'paris')
      await wrapper.find('.commune-search ul button').trigger('click')
      await typePosition(wrapper, '43.61, 3.87')
      expect(updated()).toMatchObject({
        communeCode: '75056',
        latitude: '43.61',
        longitude: '3.87',
      })
    })

    it('refuses a position that is neither, and sends nothing', async () => {
      const { wrapper } = await mountForm(user('NATIONAL_ADMIN'), shown(null))
      await typePosition(wrapper, 'près de la mairie')
      expect(wrapper.find('[role=alert]').text()).toContain('Position')
      expect(networkApi.update).not.toHaveBeenCalled()
    })
  })

  it('offers « Actif » to an admin of the region of the network only (#432)', async () => {
    const { wrapper } = await mountForm(user('NATIONAL_ADMIN'))
    expect(wrapper.find('.switches').text()).toContain('Actif')

    vi.mocked(networkApi.update).mockResolvedValue(network(3))
    const regional = {
      ...user('REGIONAL_ADMIN', [{ networkId: 3, roles: ['REFERENT'] }]),
      regions: [{ id: 1, code: '76', name: 'Occitanie', open: true, openedAt: null }],
    }
    const outside = await mountForm(regional, { ...network(3), commune: paris })
    expect(outside.wrapper.find('.switches').text()).not.toContain('Actif')
    await outside.wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(sent(vi.mocked(networkApi.update).mock.calls[0]![1])).not.toHaveProperty('active')

    const inside = await mountForm(regional, { ...network(3), commune: montpellier })
    expect(inside.wrapper.find('.switches').text()).toContain('Actif')
    await inside.wrapper.findAll('.switches input')[1]!.setValue(false)
    await inside.wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(sent(vi.mocked(networkApi.update).mock.calls[1]![1])).toMatchObject({ active: 'false' })
  })

  it('searches on Enter instead of sending the form', async () => {
    vi.mocked(networkApi.searchCommunes).mockResolvedValue([montpellier])
    const { wrapper } = await mountForm(user('NATIONAL_ADMIN'))
    const field = wrapper.find('input[type=search]')
    await field.setValue('mont')
    await field.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(networkApi.searchCommunes).toHaveBeenCalledWith('mont')
    expect(wrapper.find('.commune-search label').text()).toContain('obligatoire')
    expect(networkApi.create).not.toHaveBeenCalled()
  })

  it('sends the new commune when an admin moves a network', async () => {
    vi.mocked(networkApi.searchCommunes).mockResolvedValue([paris])
    vi.mocked(networkApi.update).mockResolvedValue(network(3))
    const { wrapper } = await mountForm(user('NATIONAL_ADMIN'), {
      ...network(3),
      commune: montpellier,
    })
    await search(wrapper, 'pa')
    await wrapper.find('ul button').trigger('click')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(sent(vi.mocked(networkApi.update).mock.calls[0]![1])).toMatchObject({
      communeCode: '75056',
    })
  })

  it('ignores an answer for an older search', async () => {
    let first!: (v: (typeof montpellier)[]) => void
    vi.mocked(networkApi.searchCommunes)
      .mockReturnValueOnce(new Promise((r) => (first = r)))
      .mockResolvedValueOnce([paris])
    const { wrapper } = await mountForm(user('NATIONAL_ADMIN'))
    await search(wrapper, 'mo')
    await search(wrapper, 'pa')
    first([montpellier])
    await flushPromises()
    expect(wrapper.findAll('ul button').map((b) => b.text())).toEqual([
      'Paris (75056), département 75, Île-de-France',
    ])
  })
})
