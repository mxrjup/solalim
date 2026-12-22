import { expect, it, vi } from 'vitest'
import api from '@/config/axios'
import { candidacyApi } from '../services/candidacy.api'

vi.mock('@/config/axios', () => ({ default: { post: vi.fn(), delete: vi.fn() } }))

it('calls the candidacy routes of the contract (ADR 0008)', async () => {
  vi.mocked(api.post).mockResolvedValue({ data: { status: 'MEMBER' } })
  await expect(candidacyApi.apply(3)).resolves.toBe('MEMBER')
  expect(api.post).toHaveBeenLastCalledWith('/network/3/candidacy')
  await candidacyApi.cancel(3)
  expect(api.delete).toHaveBeenCalledWith('/network/3/candidacy')
  await candidacyApi.leave(3)
  expect(api.post).toHaveBeenLastCalledWith('/network/3/leave')
})
