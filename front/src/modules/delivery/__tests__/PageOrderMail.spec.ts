import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import { AxiosError, type AxiosResponse } from 'axios'
import { axiosError } from '@/modules/network/__tests__/fixtures'
import { deliveryApi } from '../services/delivery.api'
import { orderMailApi } from '../services/orderMail.api'
import type { DeliveryDetailDto, DeliveryState } from '../types'
import PageOrderMail from '../views/PageOrderMail.vue'

vi.mock('vue-router', () => ({ useRoute: () => ({ params: { id: '5' } }) }))
vi.mock('../services/delivery.api', () => ({ deliveryApi: { get: vi.fn() } }))
vi.mock('../services/orderMail.api', () => ({ orderMailApi: { preview: vi.fn(), send: vi.fn() } }))
enableAutoUnmount(afterEach)

const preview = {
  subject: 'Commande « {{commande}} »',
  body: 'Bonjour {{prenom}},\n{{achats}}',
  recipients: [
    { userId: 7, firstName: 'Ana', lastName: 'Roy', amountCents: 375 },
    { userId: 8, firstName: 'Zoé', lastName: 'Verger', amountCents: 700 },
  ],
}

async function open(state: DeliveryState = 'FROZEN') {
  vi.mocked(deliveryApi.get).mockResolvedValue({
    id: 5,
    name: 'Janvier',
    state,
  } as DeliveryDetailDto)
  const wrapper = mount(PageOrderMail, {
    attachTo: document.body,
    global: { stubs: { RouterLink: RouterLinkStub } },
  })
  await flushPromises()
  return wrapper
}

describe('PageOrderMail', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(orderMailApi.preview).mockResolvedValue(preview)
  })

  it('writes to the chosen buyers with the changed text, then shows what was sent', async () => {
    vi.mocked(orderMailApi.send).mockResolvedValue({ recipients: 1 })
    const wrapper = await open()
    expect(wrapper.find('[type=submit]').text()).toBe('Envoyer à 2 acheteurs')
    expect(wrapper.text()).toContain('{{achats}} : la liste de ses achats')
    await wrapper.find('#acheteur-7').setValue(false)
    expect(wrapper.find('[type=submit]').text()).toBe('Envoyer à 1 acheteur')
    await wrapper.find('textarea').setValue('Bonjour {{prenom}}, merci !')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(orderMailApi.send).toHaveBeenCalledExactlyOnceWith(5, {
      subject: preview.subject,
      body: 'Bonjour {{prenom}}, merci !',
      userIds: [8],
    })
    expect(wrapper.find('form').exists()).toBe(false)
    expect(document.activeElement?.textContent).toContain("en cours d'envoi à 1 acheteur.")
    expect(wrapper.find('section').text()).toContain('Bonjour {{prenom}}, merci !')
    expect(wrapper.text()).not.toContain('désactivé')
  })

  it('says that a deactivated account gets nothing (#443)', async () => {
    vi.mocked(orderMailApi.send).mockResolvedValue({ recipients: 1 })
    const wrapper = await open()
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[role=status]').text()).toBe(
      "E-mail en cours d'envoi à 1 acheteur. 1 acheteur ne reçoit rien : son compte est désactivé.",
    )
  })

  it('sends nothing without a buyer', async () => {
    const wrapper = await open()
    await wrapper.findAll('.actions button')[1]!.trigger('click')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toBe('Acheteurs : cochez au moins une personne.')
    expect(orderMailApi.send).not.toHaveBeenCalled()
    const group = wrapper.find('fieldset')
    expect(wrapper.find(`#${group.attributes('aria-describedby')}`).text()).toContain('cochez')
    vi.mocked(orderMailApi.send).mockRejectedValue(axiosError(500))
    await wrapper.find('#acheteur-7').setValue(true)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(group.attributes('aria-describedby')).toBeUndefined()
  })

  it.each([
    ['TOO_SOON', 429, 'moins d’une heure'],
    ['MAIL_DISABLED', 503, "Rien n'est parti"],
    ['TEXT_TOO_LONG', 400, 'trop long'],
    ['WRONG_STATE', 409, "n'est plus gelée"],
  ])('explains %s and keeps the text', async (code, status, text) => {
    vi.mocked(orderMailApi.send).mockRejectedValue(
      new AxiosError('', '', undefined, undefined, { status, data: { code } } as AxiosResponse),
    )
    const wrapper = await open()
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain(text)
    expect(wrapper.find('textarea').element.value).toBe(preview.body)
  })

  it.each([
    ['No chosen buyer has an active account', 'désactivés'],
    ['userIds must be 1 to 1000 buyers with a purchase in this delivery', 'rechargez la page'],
  ])('explains « %s »', async (message, text) => {
    vi.mocked(orderMailApi.send).mockRejectedValue(axiosError(400, [message]))
    const wrapper = await open()
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain(text)
  })

  it('has no form for an order not frozen or without purchase', async () => {
    const wrapper = await open('OPEN')
    expect(wrapper.text()).toContain('doit être gelée')
    expect(wrapper.find('form').exists()).toBe(false)
    vi.mocked(orderMailApi.preview).mockResolvedValue({ ...preview, recipients: [] })
    expect((await open()).text()).toContain("Personne n'a d'achat")
  })

  it('explains a refusal', async () => {
    vi.mocked(orderMailApi.preview).mockRejectedValue(axiosError(403))
    expect((await open()).find('[role=alert]').text()).toContain('réservée')
  })
})
