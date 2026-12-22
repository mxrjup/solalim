import api from '@/config/axios'
import type { AuthMeDto } from '../types/AuthMeDto'

export interface RegisterRequest {
  firstName: string
  lastName: string
  email: string
  /** '' : no number. */
  phone: string
  password: string
}

/** Session in an httpOnly cookie set by the API: the front never sees a token. */
export const authApi = {
  async login(email: string, password: string): Promise<AuthMeDto> {
    const { data } = await api.post<AuthMeDto>('/auth/login', { email, password })
    return data
  },

  /** Creates the account and opens its session (V4). */
  async register(account: RegisterRequest): Promise<AuthMeDto> {
    const { data } = await api.post<AuthMeDto>('/auth/register', account)
    return data
  },

  async logout(): Promise<void> {
    await api.post('/auth/logout')
  },

  async me(): Promise<AuthMeDto> {
    const { data } = await api.get<AuthMeDto>('/auth/me')
    return data
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await api.post('/auth/password', { currentPassword, newPassword })
  },
}
