import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { networkApi } from '../services/network.api'
import PageNetworkDetail from '../views/PageNetworkDetail.vue'
import { montpellier, network } from './fixtures'
import { useNetworkStore } from '../store'
import type { NetworkResponseDto } from '../types/NetworkResponseDto'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'

const flags = vi.hoisted(() => ({ parityEnabled: false }))
vi.mock('@/config/features', () => flags)
vi.mock('../services/network.api', () => ({
  PAGE_SIZE: 10,
  networkApi: { getOne: vi.fn(), delete: vi.fn() },
}))

// jsdom has no modal dialog. The browser part (inert page, Escape) was checked by hand in Chromium; the e2e tests (T33a) will cover it.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    if (!this.open) return
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
})
enableAutoUnmount(afterEach)
afterAll(() => {
  const proto = HTMLDialogElement.prototype as Partial<HTMLDialogElement>
  delete proto.showModal
  delete proto.close
})

async function mountPage(me: AuthMeDto | null = user('NATIONAL_ADMIN'), shown = network(3)) {
  document.title = ''
  setActivePinia(createPinia())
  useAuthStore().user = me
  vi.mocked(networkApi.getOne).mockResolvedValue(shown)
  vi.mocked(networkApi.delete).mockReset().mockResolvedValue(undefined)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/network/:id', component: PageNetworkDetail },
      { path: '/network', component: { template: '<p>liste</p>' } },
    ],
  })
  await router.push('/network/3')
  const wrapper = mount(PageNetworkDetail, {
    global: { plugins: [router] },
    attachTo: document.body,
  })
  await flushPromises()
  const button = (text: string) => wrapper.findAll('button').find((b) => b.text() === text)!
  return { wrapper, router, button, dialog: wrapper.find('dialog').element as HTMLDialogElement }
}

describe('PageNetworkDetail', () => {
  it('shows Modifier and Supprimer by role (ADR 0005, section 7)', async () => {
    const inMontpellier: NetworkResponseDto = { ...network(3), commune: montpellier }
    const labels = async (me: AuthMeDto | null, shown = inMontpellier) =>
      (await mountPage(me, shown)).wrapper.findAll('.button a, .button button').map((b) => b.text())
    const regional = (code: string) => ({
      ...user('REGIONAL_ADMIN'),
      regions: [{ id: 1, code, name: 'Région', open: true, openedAt: null }],
    })
    expect(await labels(null)).toEqual([])
    expect(await labels(user('NONE', [{ networkId: 3, roles: ['BUYER'] }]))).toEqual([])
    expect(await labels(user('NONE', [{ networkId: 3, roles: ['REFERENT'] }]))).toEqual([
      'Modifier',
    ])
    expect(await labels(user('NATIONAL_ADMIN'))).toEqual(['Modifier', 'Supprimer'])
    expect(await labels(regional('76'))).toEqual(['Modifier', 'Supprimer'])
    // Out of their regions, or a network without commune: no button.
    expect(await labels(regional('11'))).toEqual([])
    expect(await labels(regional('76'), network(3))).toEqual([])
  })

  it('shows Annuaire to managers and to members, not to a candidate only (P23)', async () => {
    flags.parityEnabled = true
    const directory = async (me: AuthMeDto) =>
      (await mountPage(me)).wrapper.findAll('.button a').some((b) => b.text() === 'Annuaire')
    try {
      expect(await directory(user('NATIONAL_ADMIN'))).toBe(true)
      expect(await directory(user('NONE', [{ networkId: 3, roles: ['BUYER'] }]))).toBe(true)
      expect(
        await directory(user('NONE', [{ networkId: 3, roles: ['CANDIDATE', 'PRODUCER'] }])),
      ).toBe(true)
      expect(await directory(user('NONE', [{ networkId: 3, roles: ['CANDIDATE'] }]))).toBe(false)
      expect(await directory(user('NONE', [{ networkId: 4, roles: ['BUYER'] }]))).toBe(false)
    } finally {
      flags.parityEnabled = false
    }
  })

  it('shows the commune, the department, the region and the states', async () => {
    const { wrapper } = await mountPage(user('NATIONAL_ADMIN'), {
      ...network(3),
      commune: montpellier,
      shortDescription: 'Paniers bio',
      visible: false,
      active: false,
    })
    expect(wrapper.find('.location').text()).toBe('Montpellier, département 34, Occitanie')
    expect(wrapper.find('.states').text()).toBe('Masqué, Inactif')
    expect(wrapper.find('.short').text()).toBe('Paniers bio')
    expect(document.title).toBe('Réseau 3, Solalim')
    // Parity flag off (P00): no candidacy yet.
    expect(wrapper.text()).not.toContain('Votre adhésion')
  })

  it('shows the long description with its formatting, as the back cleaned it', async () => {
    const { wrapper } = await mountPage(null, {
      ...network(3),
      description: '<h2>Notre réseau</h2><p>Des <strong>paniers</strong> bio</p>',
    })
    // The titles of the text sit under the h2 « Description » of the page.
    expect(wrapper.find('.description h2').exists()).toBe(false)
    expect(wrapper.find('.description h3').text()).toBe('Notre réseau')
    expect(wrapper.find('.description strong').text()).toBe('paniers')
  })

  it('shows no empty Description heading when the network has no description', async () => {
    const { wrapper } = await mountPage(null, { ...network(3), description: null })
    expect(wrapper.text()).not.toContain('Description')
  })

  it('never renames the next page with a late answer', async () => {
    const { wrapper } = await mountPage()
    let answer!: (network: NetworkResponseDto) => void
    vi.mocked(networkApi.getOne).mockReturnValue(new Promise((done) => (answer = done)))
    const late = useNetworkStore().fetchNetwork(3)
    wrapper.unmount()
    document.title = 'Aide, Solalim'
    answer(network(3))
    await late
    await flushPromises()
    expect(document.title).toBe('Aide, Solalim')
  })

  it('asks for confirmation and deletes nothing on cancel, then gives the focus back', async () => {
    const { button, dialog } = await mountPage()
    const del = button('Supprimer')
    // Like Safari: the click does not move the focus to the button.
    ;(document.body as HTMLElement).focus()

    await del.trigger('click')
    expect(dialog.open).toBe(true)
    expect(dialog.textContent).toContain('Supprimer le réseau « Réseau 3 » ?')
    expect(networkApi.delete).not.toHaveBeenCalled()

    await button('Annuler').trigger('click')
    expect(dialog.open).toBe(false)
    expect(networkApi.delete).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(del.element)
  })

  it('deletes the network after confirmation and goes back to the list', async () => {
    const { router, button, dialog } = await mountPage()
    await button('Supprimer').trigger('click')
    await button('Supprimer définitivement').trigger('click')
    await flushPromises()

    expect(dialog.open).toBe(false)
    expect(networkApi.delete).toHaveBeenCalledWith(3)
    expect(router.currentRoute.value.path).toBe('/network')
  })
  it('closes the dialog and shows the error when the delete fails', async () => {
    const { wrapper, router, button, dialog } = await mountPage()
    vi.mocked(networkApi.delete).mockRejectedValue(new Error('boom'))
    const del = button('Supprimer')
    await del.trigger('click')
    await button('Supprimer définitivement').trigger('click')
    await flushPromises()

    expect(dialog.open).toBe(false)
    expect(document.activeElement).toBe(del.element)
    expect(wrapper.find('[role=alert]').text()).toBe('Impossible de supprimer le réseau.')
    expect(router.currentRoute.value.path).toBe('/network/3')
  })
})
