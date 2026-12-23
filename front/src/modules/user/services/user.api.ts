import api from '@/config/axios'
import type { RegionDto } from '@/modules/auth/types/AuthMeDto'
import type {
  CreateUserDto,
  CreatedUserDto,
  NetworkOptionDto,
  TemporaryPasswordDto,
  UserDto,
  UserPageDto,
} from '../types'

export const userApi = {
  async getPage(page: number, q?: string): Promise<UserPageDto> {
    const { data } = await api.get<UserPageDto>(`/user/page/${page}`, { params: { q } })
    return data
  },

  async create(dto: CreateUserDto): Promise<CreatedUserDto> {
    const { data } = await api.post<CreatedUserDto>('/user', dto)
    return data
  },

  async get(id: number): Promise<UserDto> {
    const { data } = await api.get<UserDto>(`/user/${id}`)
    return data
  },

  async update(id: number, dto: Partial<CreateUserDto> & { phone?: string | null }): Promise<UserDto> {
    const { data } = await api.put<UserDto>(`/user/${id}`, dto)
    return data
  },

  async setActive(id: number, active: boolean): Promise<UserDto> {
    const { data } = await api.post<UserDto>(`/user/${id}/${active ? 'activate' : 'deactivate'}`)
    return data
  },

  async resetPassword(id: number): Promise<TemporaryPasswordDto> {
    const { data } = await api.post<TemporaryPasswordDto>(`/user/${id}/password-reset`)
    return data
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/user/${id}`)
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
