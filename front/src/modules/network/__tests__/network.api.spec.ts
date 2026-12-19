import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '@/config/axios'
import { networkApi } from '../services/network.api'
import { network } from './fixtures'

vi.mock('@/config/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

const http = vi.mocked(api)

describe('networkApi', () => {
  beforeEach(() => vi.clearAllMocks())

  it('reads a page', async () => {
    const page = { items: [network(1)], total: 11, pageSize: 10 }
    http.get.mockResolvedValue({ data: page })
    await expect(networkApi.getPage(2)).resolves.toEqual(page)
    expect(http.get).toHaveBeenCalledWith('/network/page/2', {
      params: { region: undefined, q: undefined },
    })
  })

  it('filters a page by region', async () => {
    http.get.mockResolvedValue({ data: { items: [], total: 0, pageSize: 10 } })
    await networkApi.getPage(1, '76')
    expect(http.get).toHaveBeenCalledWith('/network/page/1', {
      params: { region: '76', q: undefined },
    })
  })

  it('searches networks by words', async () => {
    http.get.mockResolvedValue({ data: { items: [], total: 0, pageSize: 10 } })
    await networkApi.getPage(1, undefined, 'hérault')
    expect(http.get).toHaveBeenCalledWith('/network/page/1', {
      params: { region: undefined, q: 'hérault' },
    })
  })

  it('searches communes', async () => {
    http.get.mockResolvedValue({ data: [] })
    await networkApi.searchCommunes('mont')
    expect(http.get).toHaveBeenCalledWith('/communes', { params: { q: 'mont' } })
  })

  it('reads one network', async () => {
    http.get.mockResolvedValue({ data: network(3) })
    await expect(networkApi.getOne(3)).resolves.toEqual(network(3))
    expect(http.get).toHaveBeenCalledWith('/network/3')
  })

  it('sends the FormData as is on create and update', async () => {
    const form = new FormData()
    form.append('name', 'Réseau')
    http.post.mockResolvedValue({ data: network(1) })
    http.put.mockResolvedValue({ data: network(1) })

    await networkApi.create(form)
    await networkApi.update(1, form)

    expect(http.post).toHaveBeenCalledWith('/network', form)
    expect(http.put).toHaveBeenCalledWith('/network/1', form)
  })

  it('deletes', async () => {
    http.delete.mockResolvedValue({})
    await networkApi.delete(4)
    expect(http.delete).toHaveBeenCalledWith('/network/4')
  })
})
