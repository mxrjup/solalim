import api from '@/config/axios'
import type { PendingCandidacyDto } from '../types/PendingCandidacyDto'

/** Candidacies seen by the managers of the networks (P04, ADR 0008, Routes). */
export const candidacyAnswerApi = {
  async pending(): Promise<PendingCandidacyDto[]> {
    const { data } = await api.get<PendingCandidacyDto[]>('/candidacy')
    return data
  },

  async answer(networkId: number, userId: number, accept: boolean): Promise<void> {
    await api.put(`/network/${networkId}/candidacy/${userId}`, { accept })
  },

  async setValidation(networkId: number, autoValidate: boolean): Promise<void> {
    await api.put(`/network/${networkId}/validation`, { autoValidate })
  },
}
