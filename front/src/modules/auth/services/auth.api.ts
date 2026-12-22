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

  /** Support (A6): the admin's session is replaced by a read-only one as this account. */
  async impersonate(userId: number): Promise<void> {
    await api.post(`/auth/impersonate/${userId}`)
  },

  /** Gives the admin a normal session back. */
  async stopImpersonation(): Promise<void> {
    await api.post('/auth/impersonate/stop')
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await api.post('/auth/password', { currentPassword, newPassword })
  },

  /** V6: a link by e-mail. The answer is the same whether the account exists or not. */
  async forgotPassword(email: string): Promise<void> {
    await api.post('/auth/password/forgot', { email })
  },

  /** V6: `token` comes from the link. Ends every session of the account. */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    await api.post('/auth/password/reset', { token, newPassword })
  },
}
