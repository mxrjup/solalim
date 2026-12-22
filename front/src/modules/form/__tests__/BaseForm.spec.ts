import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import BaseForm from '../BaseForm.vue'
import ElementForm from '../ElementForm.vue'
import { errorsByField } from '../fieldErrors'
import PageSelector from '@/modules/network/components/PageSelector.vue'

enableAutoUnmount(afterEach)

describe('errorsByField', () => {
  it('keeps each sentence "Title : text." by its title', () => {
    expect([
      ...errorsByField('Nom : champ obligatoire. Adresse e-mail : format invalide. Autre erreur.'),
    ]).toEqual([
      ['Nom', 'Nom : champ obligatoire.'],
      ['Adresse e-mail', 'Adresse e-mail : format invalide.'],
    ])
    expect(errorsByField('Image : trop lourde : 5 Mo au plus.').get('Image')).toBe(
      'Image : trop lourde : 5 Mo au plus.',
    )
  })
})

function mountForm(message: string) {
  return mount(
    defineComponent(
      () => () =>
        h(
          BaseForm,
          {
            title: 'Réseau',
            action: async () => {
              throw new Error(message)
            },
          },
          () => [
            h(ElementForm, { title: 'Nom', obligatory: true }),
            h(ElementForm, { title: 'Description' }),
            h(ElementForm, { title: 'Image (JPEG, PNG ou WebP, 5 Mo au plus)', type: 'file' }),
          ],
        ),
    ),
  )
}

describe('BaseForm', () => {
  it('has a real heading and says what the star means', () => {
    const wrapper = mountForm('')
    expect(wrapper.find('h2').text()).toBe('Réseau')
    expect(wrapper.text()).toContain('Les champs marqués d’un astérisque (*) sont obligatoires.')
    expect(wrapper.find('label span[aria-hidden=true]').text()).toBe('*')
  })

  it('keeps the focus on the button, and sends once for two clicks (RGAA 12.8)', async () => {
    let fail!: (e: Error) => void
    const action = vi.fn(() => new Promise<void>((_, reject) => (fail = reject)))
    const form = mount(BaseForm, { props: { title: 'Réseau', action }, attachTo: document.body })
    const button = form.find<HTMLButtonElement>('button[type=submit]')
    button.element.focus()
    await form.find('form').trigger('submit')
    await form.find('form').trigger('submit')
    expect(action).toHaveBeenCalledTimes(1)
    expect(button.element.disabled).toBe(false)

    fail(new Error('Raté.'))
    await flushPromises()
    expect(form.find('[role=alert]').text()).toBe('Raté.')
    expect(document.activeElement).toBe(button.element)
    await form.find('form').trigger('submit')
    expect(action).toHaveBeenCalledTimes(2)
  })

  it('links an error of the API to its field (RGAA 11.10)', async () => {
    const wrapper = mountForm('Nom : un réseau porte déjà ce nom.')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    const [name, description] = wrapper.findAll('input')
    const id = name!.attributes('aria-describedby')!
    expect(name!.attributes('aria-invalid')).toBe('true')
    expect(wrapper.find(`#${id}`).text()).toBe('Nom : un réseau porte déjà ce nom.')
    expect(description!.attributes('aria-invalid')).toBeUndefined()
    expect(wrapper.find('[role=alert]').text()).toBe('Nom : un réseau porte déjà ce nom.')
  })

  it('finds the field of a title with a hint in brackets', async () => {
    const wrapper = mountForm('Image : champ obligatoire.')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('input[type=file]').attributes('aria-invalid')).toBe('true')
  })
})

describe('PageSelector', () => {
  it('keeps the focus in the pager when "Suivant" becomes disabled (RGAA 7.3)', async () => {
    const hasNext = ref(true)
    const wrapper = mount(
      defineComponent(() => () => h(PageSelector, { page: 2, hasNext: hasNext.value })),
      { attachTo: document.body },
    )
    const next = wrapper.findAll('button')[1]!.element
    next.focus()
    hasNext.value = false
    await flushPromises()
    expect(document.activeElement).toBe(wrapper.findAll('button')[0]!.element)
  })

  it('does not move a focus that is elsewhere', async () => {
    const hasNext = ref(true)
    mount(
      defineComponent(() => () => h(PageSelector, { page: 2, hasNext: hasNext.value })),
      {
        attachTo: document.body,
      },
    )
    const outside = document.createElement('input')
    document.body.append(outside)
    outside.focus()
    hasNext.value = false
    await flushPromises()
    expect(document.activeElement).toBe(outside)
    outside.remove()
  })
})
