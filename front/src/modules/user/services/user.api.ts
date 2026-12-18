import api from '@/config/axios'
import type { UserPageDto } from '../types'

export const userApi = {
  async getPage(page: number): Promise<UserPageDto> {
    const { data } = await api.get<UserPageDto>(`/user/page/${page}`)
    return data
  },
}
