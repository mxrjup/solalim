import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { AxiosError, AxiosHeaders } from 'axios'
import { networkApi } from '../services/network.api'
import { subgroupApi } from '../services/subgroup.api'
import PageSubgroups from '../views/PageSubgroups.vue'
import { montpellier, network } from './fixtures'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'

vi.mock('../services/network.api', () => ({ networkApi: { getOne: vi.fn() } }))
vi.mock('../services/subgroup.api', () => ({
  subgroupApi: { list: vi.fn(), create: vi.fn(), rename: vi.fn(), remove: vi.fn() },
}))

const sg = (id: number, name: string) => ({ id, networkId: 2, name })

const conflict = (code: string) =>
  new AxiosError('x', '409', undefined, undefined, {
    status: 409,
    statusText: 'Conflict',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { code },
  })

let mounted: VueWrapper | undefined

async function mountPage(globalRole: 'NATIONAL_ADMIN' | 'REGIONAL_ADMIN' = 'NATIONAL_ADMIN') {
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().user = {
    ...user(globalRole),
    regions: [{ id: 1, code: '11', name: 'Île-de-France', open: true, openedAt: null }],
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/network/:id/sous-groupes', component: PageSubgroups },
      { path: '/:p(.*)', component: { template: '<p/>' } },
    ],
  })
  await router.push('/network/2/sous-groupes')
  const wrapper = mount(PageSubgroups, {
    global: { plugins: [router, pinia] },
    attachTo: document.body,
  })
  mounted = wrapper
  await flushPromises()
  return { wrapper, router }
}

// attachTo: document.body keeps the page in the DOM until it is unmounted.
afterEach(() => mounted?.unmount())

// jsdom has no <dialog> methods.
beforeEach(() => {
  vi.clearAllMocks()
  HTMLDialogElement.prototype.showModal = vi.fn()
  HTMLDialogElement.prototype.close = vi.fn()
  vi.mocked(networkApi.getOne).mockResolvedValue({ ...network(2), commune: montpellier })
})

describe('PageSubgroups', () => {
  it('lists the sub-groups, adds one in name order and says it', async () => {
    vi.mocked(subgroupApi.list).mockResolvedValue([sg(1, 'Halle'), sg(3, 'Marché')])
    vi.mocked(subgroupApi.create).mockResolvedValue(sg(4, 'Gare'))
    const { wrapper } = await mountPage()

    expect(subgroupApi.list).toHaveBeenCalledWith(2)
    expect(wrapper.findAll('.name').map((n) => n.text())).toEqual(['Halle', 'Marché'])

    await wrapper.find('#nouveau-nom').setValue('  Gare ')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(subgroupApi.create).toHaveBeenCalledWith(2, 'Gare')
    expect(wrapper.findAll('.name').map((n) => n.text())).toEqual(['Gare', 'Halle', 'Marché'])
    expect(wrapper.find('[role=status]').text()).toBe('Sous-groupe « Gare » ajouté.')
    expect((wrapper.find('#nouveau-nom').element as HTMLInputElement).value).toBe('')
  })

  it('says when the network has no sub-group, and shows a taken name in French', async () => {
    vi.mocked(subgroupApi.list).mockResolvedValue([])
    vi.mocked(subgroupApi.create).mockRejectedValue(conflict('SUBGROUP_NAME_TAKEN'))
    const { wrapper } = await mountPage()

    expect(wrapper.text()).toContain("Ce réseau n'a pas de sous-groupe.")
    await wrapper.find('#nouveau-nom').setValue('Halle')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[role=alert]').text()).toBe('Ce réseau a déjà un sous-groupe de ce nom.')
    expect((wrapper.find('#nouveau-nom').element as HTMLInputElement).value).toBe('Halle')
  })

  it('renames a sub-group and gives the focus back to its button', async () => {
    vi.mocked(subgroupApi.list).mockResolvedValue([sg(1, 'Halle')])
    vi.mocked(subgroupApi.rename).mockResolvedValue(sg(1, 'Grande halle'))
    const { wrapper } = await mountPage()

    await wrapper.find('#renommer-1').trigger('click')
    await flushPromises()
    expect(document.activeElement?.id).toBe('nom-1')
    expect(wrapper.find('label[for=nom-1]').text()).toBe('Nouveau nom de « Halle »')

    await wrapper.find('#nom-1').setValue('Grande halle')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(subgroupApi.rename).toHaveBeenCalledWith(1, 'Grande halle')
    expect(wrapper.find('.name').text()).toBe('Grande halle')
    expect(document.activeElement?.id).toBe('renommer-1')
  })

  it('deletes after the confirmation, and explains a sub-group that still has members', async () => {
    vi.mocked(subgroupApi.list).mockResolvedValue([sg(1, 'Halle'), sg(3, 'Marché')])
    vi.mocked(subgroupApi.remove)
      .mockRejectedValueOnce(conflict('SUBGROUP_NOT_EMPTY'))
      .mockResolvedValueOnce(undefined)
    const { wrapper } = await mountPage()
    const confirm = () =>
      wrapper.findAll('dialog button').find((b) => b.text() === 'Supprimer définitivement')!

    await wrapper.find('[aria-label="Supprimer Halle"]').trigger('click')
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled()
    expect(wrapper.find('#confirm-title').text()).toBe('Supprimer le sous-groupe « Halle » ?')
    await confirm().trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toBe(
      'Ce sous-groupe a encore des membres. Changez-les de sous-groupe, puis réessayez.',
    )
    expect(wrapper.findAll('.name')).toHaveLength(2)

    await wrapper.find('[aria-label="Supprimer Halle"]').trigger('click')
    await confirm().trigger('click')
    await flushPromises()
    expect(subgroupApi.remove).toHaveBeenLastCalledWith(1)
    expect(wrapper.findAll('.name').map((n) => n.text())).toEqual(['Marché'])
    expect(wrapper.find('[role=status]').text()).toBe('Sous-groupe « Halle » supprimé.')
  })

  it('offers to retry a failed load, never an empty list', async () => {
    vi.mocked(subgroupApi.list)
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce([sg(1, 'Halle')])
    const { wrapper } = await mountPage()

    expect(wrapper.find('[role=alert]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain("Ce réseau n'a pas de sous-groupe.")
    expect(wrapper.find('#nouveau-nom').exists()).toBe(false)

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Réessayer')!
      .trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').exists()).toBe(false)
    expect(wrapper.find('.name').text()).toBe('Halle')
  })

  it('refuses a name made of spaces without calling the API', async () => {
    vi.mocked(subgroupApi.list).mockResolvedValue([])
    const { wrapper } = await mountPage()

    await wrapper.find('#nouveau-nom').setValue('   ')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(subgroupApi.create).not.toHaveBeenCalled()
    expect(wrapper.find('[role=alert]').text()).toBe('Nom du sous-groupe : champ obligatoire.')
  })

  it('keeps the rename field open when the name is taken', async () => {
    vi.mocked(subgroupApi.list).mockResolvedValue([sg(1, 'Halle'), sg(3, 'Marché')])
    vi.mocked(subgroupApi.rename).mockRejectedValue(conflict('SUBGROUP_NAME_TAKEN'))
    const { wrapper } = await mountPage()

    await wrapper.find('#renommer-1').trigger('click')
    await flushPromises()
    await wrapper.find('#nom-1').setValue('Marché')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[role=alert]').text()).toBe('Ce réseau a déjà un sous-groupe de ce nom.')
    expect(wrapper.find('#nom-1').exists()).toBe(true)
    expect(wrapper.findAll('.name').map((n) => n.text())).toEqual(['Marché'])
  })

  it('sends a regional admin out of the network region to the 403 page', async () => {
    const { router } = await mountPage('REGIONAL_ADMIN')
    expect(router.currentRoute.value.path).toBe('/interdit')
    expect(subgroupApi.list).not.toHaveBeenCalled()
  })
})
