import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { networkApi } from '../services/network.api'
import PageNetworkDetail from '../views/PageNetworkDetail.vue'
import { network } from './fixtures'

vi.mock('../services/network.api', () => ({
  PAGE_SIZE: 10,
  networkApi: { getOne: vi.fn(), delete: vi.fn() },
}))

// jsdom has no modal dialog: the browser part (inert page, Escape) is checked with Playwright.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
})
afterAll(() => {
  const proto = HTMLDialogElement.prototype as Partial<HTMLDialogElement>
  delete proto.showModal
  delete proto.close
})

async function mountPage() {
  setActivePinia(createPinia())
  vi.mocked(networkApi.getOne).mockResolvedValue(network(3))
  vi.mocked(networkApi.delete).mockReset().mockResolvedValue(undefined)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/network/:id', component: PageNetworkDetail },
      { path: '/network', component: { template: '<p>liste</p>' } },
    ],
  })
  await router.push('/network/3')
  const wrapper = mount(PageNetworkDetail, { global: { plugins: [router] }, attachTo: document.body })
  await flushPromises()
  const button = (text: string) => wrapper.findAll('button').find((b) => b.text() === text)!
  return { wrapper, router, button, dialog: wrapper.find('dialog').element as HTMLDialogElement }
}

describe('PageNetworkDetail', () => {
  it('asks for confirmation and deletes nothing on cancel, then gives the focus back', async () => {
    const { wrapper, button, dialog } = await mountPage()
    const del = button('Supprimer')
    ;(del.element as HTMLElement).focus()

    await del.trigger('click')
    expect(dialog.open).toBe(true)
    expect(dialog.textContent).toContain('Supprimer le réseau « Réseau 3 » ?')
    expect(networkApi.delete).not.toHaveBeenCalled()

    await button('Annuler').trigger('click')
    expect(dialog.open).toBe(false)
    expect(networkApi.delete).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(del.element)
    wrapper.unmount()
  })

  it('deletes the network after confirmation and goes back to the list', async () => {
    const { wrapper, router, button, dialog } = await mountPage()
    await button('Supprimer').trigger('click')
    await button('Supprimer définitivement').trigger('click')
    await flushPromises()

    expect(dialog.open).toBe(false)
    expect(networkApi.delete).toHaveBeenCalledWith(3)
    expect(router.currentRoute.value.path).toBe('/network')
    wrapper.unmount()
  })
  it('closes the dialog and shows the error when the delete fails', async () => {
    const { wrapper, router, button, dialog } = await mountPage()
    vi.mocked(networkApi.delete).mockRejectedValue(new Error('boom'))
    const del = button('Supprimer')
    ;(del.element as HTMLElement).focus()
    await del.trigger('click')
    await button('Supprimer définitivement').trigger('click')
    await flushPromises()

    expect(dialog.open).toBe(false)
    expect(document.activeElement).toBe(del.element)
    expect(wrapper.find('[role=alert]').text()).toBe('Impossible de supprimer le réseau.')
    expect(router.currentRoute.value.path).toBe('/network/3')
    wrapper.unmount()
  })
})
