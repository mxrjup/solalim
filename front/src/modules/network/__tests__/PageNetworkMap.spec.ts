import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import L from 'leaflet'
import { enableAutoUnmount, flushPromises, mount, RouterLinkStub } from '@vue/test-utils'
import PageNetworkMap from '../views/PageNetworkMap.vue'
import { mapApi } from '../services/map.api'

const popups: string[] = []
vi.mock('leaflet', () => {
  const layer = { addTo: vi.fn().mockReturnThis(), bindPopup: vi.fn() }
  layer.bindPopup.mockImplementation((html: string) => (popups.push(html), layer))
  const map = { setView: vi.fn().mockReturnThis(), remove: vi.fn(), on: vi.fn() }
  return {
    default: {
      map: vi.fn(() => map),
      tileLayer: vi.fn(() => layer),
      circleMarker: vi.fn(() => layer),
      control: { zoom: vi.fn(() => layer) },
    },
  }
})
vi.mock('leaflet/dist/leaflet.css', () => ({}))
vi.mock('../services/map.api', () => ({ mapApi: { points: vi.fn() } }))

enableAutoUnmount(afterEach)

const point = (id: number, name: string) => ({
  id,
  name,
  latitude: 43.6,
  longitude: 3.9,
  commune: { code: '34172', name: 'Montpellier', region: { code: '76', name: 'Occitanie' } },
})

const mountPage = (options: { attachTo?: HTMLElement } = {}) =>
  mount(PageNetworkMap, { ...options, global: { stubs: { RouterLink: RouterLinkStub } } })

describe('PageNetworkMap', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    popups.length = 0
  })

  it('loads no third-party tile before the user asks for the map', async () => {
    vi.mocked(mapApi.points).mockResolvedValue([point(1, 'A')])
    const wrapper = mountPage({ attachTo: document.body })
    await flushPromises()
    expect(wrapper.find('.map').exists()).toBe(false)
    expect(L.tileLayer).not.toHaveBeenCalled()
    expect(wrapper.findAll('li')).toHaveLength(1)

    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(L.tileLayer).toHaveBeenCalledOnce()
    expect(wrapper.find('button').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.find('.map').element)

    const map = vi.mocked(L.map).mock.results[0]!.value as { remove: () => void }
    wrapper.unmount()
    expect(map.remove).toHaveBeenCalledOnce()
  })

  it('lists the same networks as the map and escapes names in popups', async () => {
    vi.mocked(mapApi.points).mockResolvedValue([point(1, 'Réseau <b>A</b>'), point(2, 'B')])
    const wrapper = mountPage()
    await flushPromises()
    await wrapper.find('button').trigger('click')
    await flushPromises()

    expect(wrapper.find('[role=status]').text()).toBe('2 réseaux sur la carte.')
    const items = wrapper.findAll('li')
    expect(items).toHaveLength(2)
    expect(items[0]!.text()).toBe('Réseau <b>A</b>, Montpellier, Occitanie')
    expect(wrapper.findComponent(RouterLinkStub).props('to')).toBe('/network/1')
    expect(popups[0]).toBe('<a href="/network/1">Réseau &lt;b&gt;A&lt;/b&gt;</a>')
  })

  it('says when the map does not load', async () => {
    vi.mocked(mapApi.points).mockRejectedValue(new Error('down'))
    const wrapper = mountPage()
    await flushPromises()
    expect(wrapper.find('[role=alert]').text()).toBe(
      'La carte ne se charge pas. Rechargez la page.',
    )
    expect(wrapper.find('.map').exists()).toBe(false)
  })
})
