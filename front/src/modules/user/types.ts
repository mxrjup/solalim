// Contract: docs/adr/0005-authentication-roles-and-memberships.md (Routes des comptes).
import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'

export interface UserDto extends AuthMeDto {
  active: boolean
  createdAt: string
  lastLoginAt: string | null
  /** Not null: a temporary password waits to be changed. */
  temporaryPasswordExpiresAt: string | null
}

export interface UserPageDto {
  items: UserDto[]
  total: number
  pageSize: number
}
