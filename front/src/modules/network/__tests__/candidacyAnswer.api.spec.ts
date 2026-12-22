import { expect, it, vi } from 'vitest'
import api from '@/config/axios'
import { candidacyAnswerApi } from '../services/candidacyAnswer.api'

vi.mock('@/config/axios', () => ({ default: { get: vi.fn(), put: vi.fn() } }))

it('calls the manager routes of the contract (ADR 0008)', async () => {
  vi.mocked(api.get).mockResolvedValue({ data: [] })
  await expect(candidacyAnswerApi.pending()).resolves.toEqual([])
  expect(api.get).toHaveBeenCalledWith('/candidacy')
  await candidacyAnswerApi.answer(3, 8, false)
  expect(api.put).toHaveBeenLastCalledWith('/network/3/candidacy/8', { accept: false })
  await candidacyAnswerApi.setValidation(3, true)
  expect(api.put).toHaveBeenLastCalledWith('/network/3/validation', { autoValidate: true })
})
