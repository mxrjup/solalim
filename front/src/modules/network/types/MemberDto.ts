import type { MembershipRole } from '@/modules/auth/types/AuthMeDto'

/** One line of GET /network/:id/member (ADR 0008, P08). */
export interface MemberDto {
  userId: number
  firstName: string
  lastName: string
  email: string
  phone: string | null
  active: boolean
  roles: MembershipRole[]
  subgroupId: number | null
  /** Empty `roles` and `null`: no current membership in the network. */
  validFrom: string | null
}

/** Body of PUT /network/:id/member/:userId: a missing field keeps its value. */
export interface MemberRequestDto {
  isBuyer?: boolean
  isCandidate?: boolean
  isProducer?: boolean
  isReferent?: boolean
  isRegulator?: boolean
  subgroupId?: number | null
}
