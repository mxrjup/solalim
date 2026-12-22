import api from '@/config/axios'

/** Contract: `back/src/user/dto/account.dto.ts`. */
export interface AccountDto {
  email: string
  firstName: string
  lastName: string
  phone: string | null
}

/** The account of the logged-in person (C11, C13). */
export const accountApi = {
  async get(): Promise<AccountDto> {
    const { data } = await api.get<AccountDto>('/account')
    return data
  },

  /** `phone: ''` removes the number. */
  async update(account: Pick<AccountDto, 'firstName' | 'lastName' | 'phone'>): Promise<AccountDto> {
    const { data } = await api.patch<AccountDto>('/account', account)
    return data
  },

  /** Ends the memberships, stops the account and closes its sessions. */
  async leave(): Promise<void> {
    await api.post('/account/leave')
  },
}
