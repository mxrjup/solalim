import api from '@/config/axios'
import type { RegionDto } from '@/modules/auth/types/AuthMeDto'
import type { CreateUserDto, CreatedUserDto, NetworkOptionDto, UserPageDto } from '../types'

export const userApi = {
  async getPage(page: number): Promise<UserPageDto> {
    const { data } = await api.get<UserPageDto>(`/user/page/${page}`)
    return data
  },

  async create(dto: CreateUserDto): Promise<CreatedUserDto> {
    const { data } = await api.post<CreatedUserDto>('/user', dto)
    return data
  },

  async regions(): Promise<RegionDto[]> {
    const { data } = await api.get<RegionDto[]>('/region')
    return data
  },

  /** The networks the caller manages whose name starts with `q`. */
  async networkOptions(q: string): Promise<NetworkOptionDto[]> {
    const { data } = await api.get<NetworkOptionDto[]>('/network/options', { params: { q } })
    return data
  },
}
