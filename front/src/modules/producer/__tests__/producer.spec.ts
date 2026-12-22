import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'
import { squareImage } from '@/modules/delivery/squareImage'
import { axiosError } from '@/modules/network/__tests__/fixtures'
import { readPosition } from '../position'
import { producerApi } from '../services/producer.api'
import type { ProducerDto } from '../types'
import PageProducer from '../views/PageProducer.vue'
import PageProducerEdit from '../views/PageProducerEdit.vue'

vi.mock('../services/producer.api', () => ({
  producerApi: { get: vi.fn(), update: vi.fn(), setImage: vi.fn() },
}))
vi.mock('@/modules/delivery/squareImage', () => ({ squareImage: vi.fn() }))

const producer = (extra: Partial<ProducerDto> = {}): ProducerDto => ({
  id: 1,
  firstName: 'Ana',
  lastName: 'Martin',
  description: '<p>Pommes bio</p>',
  imageUrl: '/image/a.jpg',
  latitude: 43.6119,
  longitude: 3.8772,
  networks: [{ id: 2, name: 'Les Paniers' }],
  ...extra,
})
const PRODUCER = user('NONE', [{ networkId: 2, roles: ['PRODUCER'] }])

let mounted: VueWrapper | undefined
async function open(path: string, who: AuthMeDto | null) {
  useAuthStore().user = who
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/producteurs/:id', component: PageProducer },
      { path: '/producteurs/:id/modifier', component: PageProducerEdit },
      { path: '/:p(.*)', component: { template: '<p/>' } },
    ],
  })
  await router.push(path)
  const wrapper = mount(path.endsWith('modifier') ? PageProducerEdit : PageProducer, {
    global: { plugins: [router] },
    attachTo: document.body,
  })
  mounted = wrapper
  await flushPromises()
  const field = (label: string) =>
    wrapper.find<HTMLInputElement>(
      `[id="${wrapper
        .findAll('label')
        .find((l) => l.text().startsWith(label))!
        .attributes('for')}"]`,
    )
  const submit = async () => {
    await wrapper.find('form').trigger('submit')
    await flushPromises()
  }
  const pick = async () => {
    const input = field('Image')
    Object.defineProperty(input.element, 'files', { value: [new File(['x'], 'a.png')] })
    await input.trigger('change')
  }
  return { wrapper, router, field, submit, pick }
}

beforeEach(() => {
  vi.resetAllMocks()
  setActivePinia(createPinia())
  vi.mocked(producerApi.get).mockResolvedValue(producer())
  vi.mocked(producerApi.update).mockResolvedValue(producer())
})
afterEach(() => mounted?.unmount())

describe('readPosition', () => {
  it('reads a Plus Code, GPS numbers with points or commas, and an empty text', () => {
    expect(readPosition(' 8FW4V75V+8Q ')).toEqual({ plusCode: '8FW4V75V+8Q' })
    const place = { latitude: 43.61, longitude: 3.87 }
    for (const text of ['43.61, 3.87', '43.61,3.87', '43,61 3,87', '43,61 ; 3,87', '43,61, 3,87'])
      expect(readPosition(text)).toEqual(place)
    expect(readPosition('-21.1 55.5')).toEqual({ latitude: -21.1, longitude: 55.5 })
    expect(readPosition('  ')).toEqual({ latitude: null, longitude: null })
  })

  it('refuses one number, a text and a place out of the world', () => {
    for (const text of ['43,61', '43.61', 'Montpellier', '91, 3.2', '43.1, 181.2'])
      expect(readPosition(text)).toBeUndefined()
  })
})

describe('PageProducer', () => {
  it('shows the profile to a visitor, without the edit link', async () => {
    const { wrapper } = await open('/producteurs/1', null)
    expect(wrapper.find('h1').text()).toBe('Ana Martin')
    expect(document.title).toBe('Ana Martin, Solalim')
    expect(wrapper.text()).toContain('Pommes bio')
    expect(wrapper.find('img').attributes('alt')).toBe('')
    expect(wrapper.find('a[href="/network/2"]').text()).toBe('Les Paniers')
    expect(wrapper.text()).not.toContain('Modifier la fiche')
  })

  it('gives the edit link to the producer and to a referent of one of the networks only', async () => {
    const link = 'a[href="/producteurs/1/modifier"]'
    expect((await open('/producteurs/1', PRODUCER)).wrapper.find(link).exists()).toBe(true)
    const referent = (networkId: number) => ({
      ...user('NONE', [{ networkId, roles: ['REFERENT' as const] }]),
      id: 8,
    })
    mounted?.unmount()
    expect((await open('/producteurs/1', referent(2))).wrapper.find(link).exists()).toBe(true)
    mounted?.unmount()
    expect((await open('/producteurs/1', referent(3))).wrapper.find(link).exists()).toBe(false)
  })

  it('says when the producer is unknown, without a useless retry', async () => {
    vi.mocked(producerApi.get).mockRejectedValue(axiosError(404))
    const { wrapper } = await open('/producteurs/1', null)
    expect(wrapper.find('[role="alert"]').text()).toContain("n'existe pas")
    expect(wrapper.find('button').exists()).toBe(false)
  })
})

describe('PageProducerEdit', () => {
  it('sends the text, and the position only when it changed', async () => {
    const { submit, field, router } = await open('/producteurs/1/modifier', PRODUCER)
    expect(field('Position').element.value).toBe('43.6119, 3.8772')
    await submit()
    expect(producerApi.update).toHaveBeenLastCalledWith(1, { description: '<p>Pommes bio</p>' })
    expect(producerApi.setImage).not.toHaveBeenCalled()
    expect(router.currentRoute.value.path).toBe('/producteurs/1')
    await field('Position').setValue('')
    await submit()
    expect(producerApi.update).toHaveBeenLastCalledWith(
      1,
      expect.objectContaining({ latitude: null, longitude: null }),
    )
  })

  it('refuses a position that is not one, under its field, and sends nothing', async () => {
    const { submit, field, wrapper } = await open('/producteurs/1/modifier', PRODUCER)
    await field('Position').setValue('Montpellier')
    await submit()
    expect(field('Position').attributes('aria-invalid')).toBe('true')
    expect(wrapper.find('[role="alert"]').text()).toContain('Position : un code Plus')
    expect(producerApi.update).not.toHaveBeenCalled()
  })

  it('shows the refusal of a Plus Code by the API under its field', async () => {
    vi.mocked(producerApi.update).mockRejectedValue(
      axiosError(400, ['plusCode must be a full Plus Code of 8 or 10 digits, like 8FW4V75V+8Q']),
    )
    const { submit, field } = await open('/producteurs/1/modifier', PRODUCER)
    await field('Position').setValue('JV8G+2Q')
    await submit()
    expect(producerApi.update).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ plusCode: 'JV8G+2Q' }),
    )
    expect(field('Position').attributes('aria-invalid')).toBe('true')
  })

  it('sends the reduced image; a failure says that the text is saved', async () => {
    const small = new Blob(['y'])
    vi.mocked(squareImage).mockResolvedValue(small)
    vi.mocked(producerApi.setImage).mockRejectedValueOnce(axiosError(413))
    const { submit, pick, wrapper, router } = await open('/producteurs/1/modifier', PRODUCER)
    await pick()
    await submit()
    expect(producerApi.setImage).toHaveBeenCalledWith(1, small)
    expect(wrapper.find('[role="alert"]').text()).toContain('enregistrée, mais pas son image')
    await submit()
    expect(router.currentRoute.value.path).toBe('/producteurs/1')
  })

  it('still clears a position that was saved just before a failed image', async () => {
    vi.mocked(producerApi.get).mockResolvedValue(producer({ latitude: null, longitude: null }))
    vi.mocked(squareImage).mockResolvedValue(new Blob(['y']))
    vi.mocked(producerApi.setImage).mockRejectedValueOnce(axiosError(503))
    const { submit, pick, field } = await open('/producteurs/1/modifier', PRODUCER)
    await field('Position').setValue('43.6119, 3.8772')
    await pick()
    await submit()
    await field('Position').setValue('')
    await submit()
    expect(producerApi.update).toHaveBeenLastCalledWith(
      1,
      expect.objectContaining({ latitude: null, longitude: null }),
    )
  })

  it('saves nothing when the browser cannot read the image', async () => {
    vi.mocked(squareImage).mockRejectedValue(new Error('x'))
    const { submit, pick, wrapper } = await open('/producteurs/1/modifier', PRODUCER)
    await pick()
    await submit()
    expect(wrapper.find('[role="alert"]').text()).toContain("n'est pas une image lisible")
    expect(producerApi.update).not.toHaveBeenCalled()
  })

  it('sends away an account without the right, and shows no form after a failed load', async () => {
    const { router } = await open('/producteurs/1/modifier', { ...user(), id: 8 })
    expect(router.currentRoute.value.path).toBe('/interdit')
    mounted?.unmount()
    vi.mocked(producerApi.get).mockRejectedValue(axiosError(500))
    const { wrapper } = await open('/producteurs/1/modifier', PRODUCER)
    expect(wrapper.find('form').exists()).toBe(false)
    vi.mocked(producerApi.get).mockResolvedValue(producer())
    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(wrapper.find('h1').element)
    expect(wrapper.find('form').exists()).toBe(true)
  })
})
