import api from '@/config/axios'
import type { SubgroupDto } from '../types/SubgroupDto'

/** Sub-groups of a network (P02, ADR 0008 section 1). */
export const subgroupApi = {
  async list(networkId: number): Promise<SubgroupDto[]> {
    const { data } = await api.get<SubgroupDto[]>(`/network/${networkId}/subgroup`)
    return data
  },

  async create(networkId: number, name: string): Promise<SubgroupDto> {
    const { data } = await api.post<SubgroupDto>(`/network/${networkId}/subgroup`, { name })
    return data
  },

  async rename(id: number, name: string): Promise<SubgroupDto> {
    const { data } = await api.put<SubgroupDto>(`/subgroup/${id}`, { name })
    return data
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/subgroup/${id}`)
  },
}
