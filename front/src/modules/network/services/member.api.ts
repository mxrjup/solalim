import api from '@/config/axios'
import type { MemberDto, MemberRequestDto } from '../types/MemberDto'

/** Members of a network (P08, ADR 0008 section 1). */
export const memberApi = {
  async list(networkId: number): Promise<MemberDto[]> {
    const { data } = await api.get<MemberDto[]>(`/network/${networkId}/member`)
    return data
  },

  async update(networkId: number, userId: number, body: MemberRequestDto): Promise<MemberDto> {
    const { data } = await api.put<MemberDto>(`/network/${networkId}/member/${userId}`, body)
    return data
  },
}
