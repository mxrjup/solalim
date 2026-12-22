import api from '@/config/axios'
import type { DirectoryDto, MemberDto, MemberRequestDto } from '../types/MemberDto'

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

  /** Directory (P23): `subgroupId` filters the manager view only. */
  async directory(networkId: number, subgroupId?: number): Promise<DirectoryDto> {
    const { data } = await api.get<DirectoryDto>(`/network/${networkId}/directory`, {
      params: subgroupId === undefined ? {} : { subgroupId },
    })
    return data
  },
}
