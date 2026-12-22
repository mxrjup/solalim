import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { axiosError } from '@/modules/network/__tests__/fixtures'
import { accountApi } from '../services/account.api'
import { useAuthStore } from '../store'
import type { GlobalRole } from '../types/AuthMeDto'
import PageAccount from '../views/PageAccount.vue'
import { user } from './fixtures'

vi.mock('../services/account.api', () => ({
  accountApi: { get: vi.fn(), update: vi.fn(), leave: vi.fn() },
}))
vi.mock('@/modules/delivery/services/history.api', () => ({
  historyApi: { myRank: vi.fn(() => Promise.resolve({ rank: null, totalCents: 0 })) },
}))
const account = { email: 'a@example.org', firstName: 'Ana', lastName: 'Martin', phone: null }

async function open(role: GlobalRole = 'NONE') {
  useAuthStore().user = user(role)
  const wrapper = mount(PageAccount, {
    global: { stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } },
  })
  await flushPromises()
  const button = (name: string) => wrapper.findAll('button').find((b) => b.text() === name)
  return { wrapper, button }
}

describe('PageAccount', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
    vi.mocked(accountApi.get).mockResolvedValue({ ...account })
    // jsdom has no modal dialog.
    HTMLDialogElement.prototype.showModal = vi.fn()
    HTMLDialogElement.prototype.close = vi.fn()
  })

  it('saves my details and keeps the session up to date', async () => {
    const saved = { ...account, firstName: 'Anne', phone: '06 12 34 56 78' }
    vi.mocked(accountApi.update).mockResolvedValue(saved)
    const { wrapper } = await open()
    const [firstName, , phone] = wrapper.findAll('input')
    expect(firstName!.element.value).toBe('Ana')
    expect(phone!.element.value).toBe('')

    await firstName!.setValue(' Anne')
    await phone!.setValue('06 12 34 56 78')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(accountApi.update).toHaveBeenCalledWith({
      firstName: ' Anne',
      lastName: 'Martin',
      phone: '06 12 34 56 78',
    })
    expect(wrapper.find('[role=status]').text()).toBe('Vos informations sont enregistrées.')
    // The form shows what the API kept.
    expect(firstName!.element.value).toBe('Anne')
    expect(useAuthStore().user?.firstName).toBe('Anne')
  })

  it('shows the error of a field', async () => {
    vi.mocked(accountApi.update).mockRejectedValue(
      axiosError(400, ['phone must be a phone number']),
    )
    const { wrapper } = await open()
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('.field-error').text()).toBe('Téléphone : format invalide.')
    expect(wrapper.find('[role=status]').text()).toBe('')
  })

  it('closes the account after a confirmation, then logs out', async () => {
    vi.mocked(accountApi.leave).mockRejectedValueOnce(axiosError(503)).mockResolvedValueOnce()
    const { wrapper, button } = await open()
    await button('Fermer mon compte')!.trigger('click')
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled()
    expect(accountApi.leave).not.toHaveBeenCalled()

    await button('Confirmer la fermeture')!.trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toContain('Le service est indisponible.')
    expect(useAuthStore().user).not.toBeNull()

    await button('Confirmer la fermeture')!.trigger('click')
    await flushPromises()
    expect(wrapper.find('[role=status]').text()).toContain('Votre compte est fermé.')
    expect(wrapper.find('form').exists()).toBe(false)
    expect(useAuthStore().user).toBeNull()
  })

  it('does not offer the closing to an admin', async () => {
    const { wrapper, button } = await open('REGIONAL_ADMIN')
    expect(button('Fermer mon compte')).toBeUndefined()
    expect(wrapper.text()).toContain("Un compte d'administrateur ne peut pas être fermé ici.")
  })

  it('offers to load again after an error', async () => {
    vi.mocked(accountApi.get).mockRejectedValueOnce(axiosError(500))
    const { wrapper, button } = await open()
    expect(wrapper.find('form').exists()).toBe(false)
    await button('Réessayer')!.trigger('click')
    await flushPromises()
    expect(wrapper.find('form').exists()).toBe(true)
  })
})
