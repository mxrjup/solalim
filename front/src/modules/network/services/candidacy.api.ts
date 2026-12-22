import api from '@/config/axios'

/** Candidacies to a network (P04, ADR 0008, Routes). */
export const candidacyApi = {
  /** `MEMBER`: the network validates by itself and the account was accepted elsewhere. */
  async apply(networkId: number): Promise<'CANDIDATE' | 'MEMBER'> {
    const { data } = await api.post<{ status: 'CANDIDATE' | 'MEMBER' }>(
      `/network/${networkId}/candidacy`,
    )
    return data.status
  },

  async cancel(networkId: number): Promise<void> {
    await api.delete(`/network/${networkId}/candidacy`)
  },

  async leave(networkId: number): Promise<void> {
    await api.post(`/network/${networkId}/leave`)
  },
}
