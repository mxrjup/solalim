// Contract: docs/adr/0005-authentication-roles-and-memberships.md (Routes des comptes).
import type { AuthMeDto, GlobalRole } from '@/modules/auth/types/AuthMeDto'

export interface UserDto extends AuthMeDto {
  phone?: string | null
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

export interface CreateUserDto {
  email: string
  firstName: string
  lastName: string
  globalRole?: GlobalRole
  regionIds?: number[]
  referentNetworkIds?: number[]
}

export interface CreatedUserDto {
  user: UserDto
  /** Sent this once only. */
  temporaryPassword: string
}

/** Answer of POST /user/:id/password-reset: sent this once only. */
export interface TemporaryPasswordDto {
  temporaryPassword: string
  temporaryPasswordExpiresAt: string
}

/** One choice of GET /network/options. */
export interface NetworkOptionDto {
  id: number
  name: string
  commune: { name: string; region: { name: string } } | null
}
