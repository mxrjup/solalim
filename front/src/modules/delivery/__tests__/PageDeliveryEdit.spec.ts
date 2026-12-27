import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'
import { axiosError, network } from '@/modules/network/__tests__/fixtures'
import { memberApi } from '@/modules/network/services/member.api'
import { networkApi } from '@/modules/network/services/network.api'
import type { MemberDto } from '@/modules/network/types/MemberDto'
import { producerApi } from '@/modules/producer/services/producer.api'
import type { ProducerDto } from '@/modules/producer/types'
import { deliveryApi } from '../services/delivery.api'
import type { DeliveryDetailDto } from '../types'
import PageDeliveryEdit from '../views/PageDeliveryEdit.vue'

vi.mock('@/modules/network/services/network.api', () => ({ networkApi: { getOne: vi.fn() } }))
vi.mock('@/modules/network/services/member.api', () => ({ memberApi: { list: vi.fn() } }))
vi.mock('@/modules/producer/services/producer.api', () => ({ producerApi: { get: vi.fn() } }))
vi.mock('../services/delivery.api', () => ({
  deliveryApi: { get: vi.fn(), update: vi.fn(), changeState: vi.fn(), remove: vi.fn() },
}))

const delivery = (extra: Partial<DeliveryDetailDto> = {}): DeliveryDetailDto => ({
  id: 5,
  networkId: 2,
  name: 'Janvier 2027',
  state: 'OPEN',
  producer: { id: 1, firstName: 'Ana', lastName: 'Martin' },
  description: '<p>Bio</p>',
  freezeDate: '2027-01-10',
  distributionDate: null,
  purchaseCount: 0,
  products: [],
  ...extra,
})
const member = (userId: number, firstName: string, roles: MemberDto['roles']) =>
  ({ userId, firstName, lastName: 'Roy', roles }) as MemberDto
const producer = () => user('NONE', [{ networkId: 2, roles: ['PRODUCER'] }])

let mounted: VueWrapper | undefined

async function open(who: AuthMeDto = user('NATIONAL_ADMIN')) {
  useAuthStore().user = who
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/commandes/:id', component: PageDeliveryEdit },
      { path: '/:p(.*)', component: { template: '<p/>' } },
    ],
  })
  await router.push('/commandes/5')
  const wrapper = mount(PageDeliveryEdit, {
    global: { plugins: [router] },
    attachTo: document.body,
  })
  mounted = wrapper
  await flushPromises()
  return { wrapper, router }
}
const button = (wrapper: VueWrapper, text: string) =>
  wrapper.findAll('button').find((b) => b.text().includes(text))!

afterEach(() => mounted?.unmount())
beforeEach(() => {
  setActivePinia(createPinia())
  vi.resetAllMocks()
  // jsdom has no <dialog> methods.
  HTMLDialogElement.prototype.showModal = vi.fn()
  HTMLDialogElement.prototype.close = vi.fn()
  vi.mocked(deliveryApi.get).mockResolvedValue(delivery())
  vi.mocked(networkApi.getOne).mockResolvedValue(network(2))
  vi.mocked(memberApi.list).mockResolvedValue([
    member(8, 'Léo', ['PRODUCER']),
    member(9, 'Zoé', ['BUYER']),
  ])
})

describe('PageDeliveryEdit', () => {
  it('lets a manager change every field; an empty date is cleared', async () => {
    vi.mocked(deliveryApi.update).mockResolvedValue(delivery({ name: 'Paniers' }))
    const { wrapper } = await open()

    // The linked producer has no producer role any more: still offered.
    const options = wrapper.findAll('#producteur option').map((o) => o.text())
    expect(options).toEqual(['Aucun', 'Léo Roy', 'Ana Martin'])

    await wrapper.find('input[type=text]').setValue('Paniers')
    await wrapper.find('#producteur').setValue(8)
    const [freeze, distribution] = wrapper.findAll('input[type=date]')
    expect((freeze!.element as HTMLInputElement).value).toBe('2027-01-10')
    await freeze!.setValue('')
    await distribution!.setValue('2027-01-15')
    await wrapper.find('.base-form').trigger('submit')
    await flushPromises()

    expect(deliveryApi.update).toHaveBeenCalledWith(5, {
      name: 'Paniers',
      producerId: 8,
      freezeDate: null,
      distributionDate: '2027-01-15',
      description: '<p>Bio</p>',
    })
    expect(wrapper.find('.done').text()).toBe('Commande enregistrée.')
  })

  it("adds the text of the producer's profile after the description, and does not save it alone (P6)", async () => {
    vi.mocked(producerApi.get).mockResolvedValue({ description: '<p>Verger</p>' } as ProducerDto)
    vi.mocked(deliveryApi.update).mockResolvedValue(delivery())
    const { wrapper } = await open()
    await button(wrapper, 'Ajouter le texte de la fiche').trigger('click')
    await flushPromises()
    expect(producerApi.get).toHaveBeenCalledWith(1)
    expect(wrapper.find('.rich-text-input').text()).toBe('BioVerger')
    expect(wrapper.find('.done').text()).toContain('Il reste à enregistrer')
    expect(deliveryApi.update).not.toHaveBeenCalled()
    await wrapper.find('.base-form').trigger('submit')
    await flushPromises()
    expect(deliveryApi.update).toHaveBeenCalledWith(
      5,
      expect.objectContaining({ description: '<p>Bio</p><p>Verger</p>' }),
    )

    vi.mocked(producerApi.get).mockResolvedValue({ description: '' } as ProducerDto)
    await button(wrapper, 'Ajouter le texte de la fiche').trigger('click')
    await flushPromises()
    expect(wrapper.find('.done').text()).toContain("n'a pas encore de texte")

    await wrapper.find('#producteur').setValue(null)
    expect(button(wrapper, 'Ajouter le texte de la fiche')).toBeUndefined()
  })

  it('drops the text of a producer who is no longer the one chosen', async () => {
    let answer!: (producer: ProducerDto) => void
    vi.mocked(producerApi.get).mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const { wrapper } = await open()
    await button(wrapper, 'Ajouter le texte de la fiche').trigger('click')
    await wrapper.find('#producteur').setValue(null)
    answer({ description: '<p>Verger</p>' } as ProducerDto)
    await flushPromises()
    expect(wrapper.find('.rich-text-input').text()).toBe('Bio')
  })

  it('lets a manager go to any state', async () => {
    vi.mocked(deliveryApi.changeState).mockResolvedValue(delivery({ state: 'PREPARATION' }))
    const { wrapper } = await open()
    expect(wrapper.text()).not.toContain('Écrire aux acheteurs')

    expect(wrapper.findAll('#etat option')).toHaveLength(5)
    await wrapper.find('#etat').setValue('PREPARATION')
    // A double click sends one change only.
    void wrapper.find('.state').trigger('submit')
    void wrapper.find('.state').trigger('submit')
    await flushPromises()
    expect(deliveryApi.update).not.toHaveBeenCalled()
    expect(wrapper.find('[role=alert]').exists()).toBe(false)
    expect(deliveryApi.changeState).toHaveBeenCalledExactlyOnceWith(5, 'PREPARATION')
    expect(wrapper.find('#etat-titre').text()).toBe('État : En préparation')
  })

  it('offers a manager to write to the buyers of a frozen order (G16)', async () => {
    vi.mocked(deliveryApi.get).mockResolvedValue(delivery({ state: 'FROZEN' }))
    const { wrapper } = await open()
    expect(wrapper.text()).toContain('Écrire aux acheteurs')
  })

  it('gives the linked producer the next state only, and no choice of producer (P3, P4)', async () => {
    vi.mocked(deliveryApi.update).mockResolvedValue(delivery())
    vi.mocked(deliveryApi.changeState).mockResolvedValue(delivery({ state: 'FROZEN' }))
    const { wrapper } = await open(producer())

    expect(memberApi.list).not.toHaveBeenCalled()
    expect(wrapper.find('#etat, #producteur').exists()).toBe(false)
    await wrapper.find('.base-form').trigger('submit')
    await flushPromises()
    expect(vi.mocked(deliveryApi.update).mock.calls[0]![1]).not.toHaveProperty('producerId')

    await button(wrapper, "Passer à l'état").trigger('click')
    await flushPromises()
    expect(deliveryApi.changeState).toHaveBeenCalledWith(5, 'FROZEN')
    expect(document.activeElement?.id).toBe('etat-titre')
    // G16: the managers of the network only.
    expect(wrapper.text()).not.toContain('Écrire aux acheteurs')
    // Frozen: read only, with the date set by the freeze.
    expect(wrapper.find('.base-form').exists()).toBe(false)
    expect(wrapper.text()).toContain('Date de gel : 10/01/2027')
  })

  it('saves what was typed before it changes the state', async () => {
    vi.mocked(deliveryApi.update).mockResolvedValue(delivery({ name: 'Paniers' }))
    vi.mocked(deliveryApi.changeState).mockResolvedValue(
      delivery({ name: 'Paniers', state: 'FROZEN' }),
    )
    const { wrapper } = await open(producer())
    await wrapper.find('input[type=text]').setValue('Paniers')
    await button(wrapper, "Passer à l'état").trigger('click')
    await flushPromises()
    expect(vi.mocked(deliveryApi.update).mock.calls[0]![1]).toMatchObject({ name: 'Paniers' })
    expect(vi.mocked(deliveryApi.update).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(deliveryApi.changeState).mock.invocationCallOrder[0]!,
    )
    expect(wrapper.find('#etat-titre').text()).toBe('État : Gelée')
  })

  it('keeps the state and what was typed when that save fails', async () => {
    vi.mocked(deliveryApi.update).mockRejectedValue(axiosError(500))
    const { wrapper } = await open(producer())
    await wrapper.find('input[type=text]').setValue('Paniers')
    await button(wrapper, "Passer à l'état").trigger('click')
    await flushPromises()
    expect(deliveryApi.changeState).not.toHaveBeenCalled()
    expect(wrapper.find('[role=alert]').text()).toContain("L'état n'a pas changé.")
    expect((wrapper.find('input[type=text]').element as HTMLInputElement).value).toBe('Paniers')
  })

  it('stops at a half-typed date instead of erasing it (#435)', async () => {
    const { wrapper } = await open()
    // jsdom has no half-typed date: like the browser, the field is empty and invalid.
    const date = wrapper.find<HTMLInputElement>('input[type=date]')
    await date.setValue('')
    date.element.setCustomValidity('Date incomplète')
    await wrapper.find('#etat').setValue('FROZEN')
    await wrapper.find('.state').trigger('submit')
    await flushPromises()
    expect(deliveryApi.update).not.toHaveBeenCalled()
    expect(deliveryApi.changeState).not.toHaveBeenCalled()
    expect(wrapper.find('[role=alert]').text()).toContain("L'état n'a pas changé.")
  })

  it('keeps the chosen state when the change fails after the save (#435)', async () => {
    vi.mocked(deliveryApi.get).mockResolvedValue(delivery({ state: 'PREPARATION' }))
    vi.mocked(deliveryApi.update).mockResolvedValue(delivery({ state: 'PREPARATION' }))
    vi.mocked(deliveryApi.changeState)
      .mockRejectedValueOnce(axiosError(502))
      .mockResolvedValue(delivery())
    const { wrapper } = await open()
    await wrapper.find('input[type=text]').setValue('Paniers')
    await wrapper.find('#etat').setValue('OPEN')
    await wrapper.find('.state').trigger('submit')
    await flushPromises()
    expect(wrapper.find<HTMLSelectElement>('#etat').element.value).toBe('OPEN')
    await wrapper.find('.state').trigger('submit')
    await flushPromises()
    expect(deliveryApi.changeState).toHaveBeenLastCalledWith(5, 'OPEN')
    expect(wrapper.find('#etat-titre').text()).toBe('État : Ouverte')
  })

  it('warns when an order is reopened with a past freeze date, until the date is changed (#436)', async () => {
    const past = { freezeDate: '2020-01-10' }
    vi.mocked(deliveryApi.get).mockResolvedValue(delivery({ ...past, state: 'FROZEN' }))
    vi.mocked(deliveryApi.changeState).mockResolvedValue(delivery(past))
    vi.mocked(deliveryApi.update).mockResolvedValue(delivery({ freezeDate: '2999-01-10' }))
    const { wrapper } = await open()
    const warning = 'La date de gel est passée.'
    expect(wrapper.text()).not.toContain(warning)
    await wrapper.find('#etat').setValue('OPEN')
    await wrapper.find('.state').trigger('submit')
    await flushPromises()
    expect(wrapper.find('.card [role=status]').text()).toContain(warning)
    await wrapper.find('input[type=date]').setValue('2999-01-10')
    await wrapper.find('.base-form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).not.toContain(warning)
  })

  it('refuses a second action while a save runs, and says so', async () => {
    vi.mocked(deliveryApi.update).mockReturnValue(new Promise(() => {}))
    const { wrapper } = await open()
    await wrapper.find('.base-form').trigger('submit')
    await button(wrapper, 'Supprimer définitivement').trigger('click')
    expect(deliveryApi.remove).not.toHaveBeenCalled()
    expect(wrapper.find('[role=alert]').text()).toContain('Une autre action est en cours.')
    await wrapper.find('.state').trigger('submit')
    expect(deliveryApi.changeState).not.toHaveBeenCalled()
  })

  it('says that a delivery is missing, without a button to try again', async () => {
    vi.mocked(deliveryApi.get).mockRejectedValue(axiosError(404))
    const { wrapper } = await open()
    expect(wrapper.find('[role=alert]').text()).toContain("Cette commande n'existe pas")
    expect(button(wrapper, 'Réessayer')).toBeUndefined()
  })

  it('shows no form to someone who may only read the delivery', async () => {
    vi.mocked(deliveryApi.get).mockResolvedValue(delivery({ producer: null }))
    const { wrapper } = await open(producer())
    expect(wrapper.text()).toContain('Vous ne pouvez pas modifier cette commande.')
    expect(wrapper.find('form').exists()).toBe(false)
    expect(button(wrapper, 'Supprimer')).toBeUndefined()
  })

  it.each([
    ['ADMINS', 'Seuls ceux qui gèrent le réseau peuvent changer cet état.'],
    ['TERMINATED', 'La commande est finie'],
  ] as const)('gives the producer no state button in state %s', async (state, text) => {
    vi.mocked(deliveryApi.get).mockResolvedValue(delivery({ state }))
    const { wrapper } = await open(producer())
    expect(wrapper.text()).toContain(text)
    expect(button(wrapper, 'Passer à')).toBeUndefined()
  })

  it('shows no form to a linked producer who lost the role', async () => {
    const { wrapper } = await open(user('NONE', [{ networkId: 2, roles: ['BUYER'] }]))
    expect(wrapper.text()).toContain('Vous ne pouvez pas modifier cette commande.')
  })

  it('explains a conflict and keeps what was typed', async () => {
    const conflict = axiosError(409)
    Object.assign(conflict.response.data, { code: 'DELIVERY_STATE' })
    vi.mocked(deliveryApi.update).mockRejectedValue(conflict)
    const { wrapper } = await open()
    await wrapper.find('input[type=text]').setValue('Paniers')
    await wrapper.find('.base-form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain('La commande a changé entre-temps.')
    expect((wrapper.find('input[type=text]').element as HTMLInputElement).value).toBe('Paniers')
  })

  it('shows the errors of the API in French, the one of the date under its field', async () => {
    vi.mocked(deliveryApi.update).mockRejectedValue(
      axiosError(400, [
        'producerId must be a producer of this network',
        'freezeDate must be a valid ISO 8601 date string',
      ]),
    )
    const { wrapper } = await open()
    await wrapper.find('.base-form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('input[type=date]').attributes('aria-invalid')).toBe('true')
    expect(wrapper.find('.error-msg').text()).toBe(
      "Producteur : cette personne n'est plus producteur du réseau. Date de gel : date invalide.",
    )
  })

  it('deletes after a confirmation, then goes back to the dashboard', async () => {
    const { wrapper, router } = await open()
    await button(wrapper, 'Supprimer la commande').trigger('click')
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled()
    expect(deliveryApi.remove).not.toHaveBeenCalled()
    await button(wrapper, 'Supprimer définitivement').trigger('click')
    await flushPromises()
    expect(deliveryApi.remove).toHaveBeenCalledWith(5)
    expect(router.currentRoute.value.path).toBe('/administration')
  })

  it('offers to try again when the delivery does not load', async () => {
    vi.mocked(deliveryApi.get).mockRejectedValueOnce(axiosError(500))
    const { wrapper } = await open()
    expect(wrapper.find('[role=alert]').text()).toContain('Impossible de charger la commande')
    await button(wrapper, 'Réessayer').trigger('click')
    await flushPromises()
    expect(wrapper.find('.base-form').exists()).toBe(true)
  })
})
