// Contract: docs/adr/0005-authentication-roles-and-memberships.md (Types).
export type GlobalRole = 'NONE' | 'REGIONAL_ADMIN' | 'NATIONAL_ADMIN'
export type MembershipRole = 'BUYER' | 'CANDIDATE' | 'PRODUCER' | 'REFERENT' | 'REGULATOR'

export interface RegionDto {
  id: number
  code: string
  name: string
  open: boolean
  openedAt: string | null
}

export interface MembershipDto {
  networkId: number
  networkName: string
  roles: MembershipRole[]
  subgroupId: number | null
  validFrom: string
}

export interface AuthMeDto {
  id: number
  email: string
  firstName: string
  lastName: string
  globalRole: GlobalRole
  regions: RegionDto[]
  memberships: MembershipDto[]
  mustChangePassword: boolean
  /** The national admin behind a support session (section 9): the banner is shown. Absent from /user. */
  impersonatedBy?: { id: number; firstName: string; lastName: string } | null
}
