import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '@/config/axios'
import { memberApi } from '../services/member.api'

vi.mock('@/config/axios', () => ({ default: { get: vi.fn(), put: vi.fn() } }))

const http = vi.mocked(api)

describe('memberApi', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists the members of a network', async () => {
    http.get.mockResolvedValue({ data: [] })
    await expect(memberApi.list(2)).resolves.toEqual([])
    expect(http.get).toHaveBeenCalledWith('/network/2/member')
  })

  it('changes the roles of a member', async () => {
    http.put.mockResolvedValue({ data: { userId: 3 } })
    await memberApi.update(2, 3, { isProducer: true, subgroupId: null })
    expect(http.put).toHaveBeenCalledWith('/network/2/member/3', {
      isProducer: true,
      subgroupId: null,
    })
  })

  it('reads the directory, with or without a sub-group', async () => {
    http.get.mockResolvedValue({ data: { scope: 'MEMBER', entries: [] } })
    await expect(memberApi.directory(2)).resolves.toEqual({ scope: 'MEMBER', entries: [] })
    expect(http.get).toHaveBeenCalledWith('/network/2/directory', { params: {} })
    await memberApi.directory(2, 7)
    expect(http.get).toHaveBeenLastCalledWith('/network/2/directory', { params: { subgroupId: 7 } })
  })
})
