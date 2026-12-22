/** GET /candidacy sends the oldest first, never more than this (candidacy.service.ts of the back). */
export const PENDING_LIMIT = 200

/** Same shape as PendingCandidacyDto in back/src/candidacy/dto/candidacy.dto.ts. */
export interface PendingCandidacyDto {
  networkId: number
  networkName: string
  userId: number
  firstName: string
  lastName: string
  email: string
  phone: string | null
  since: string
}
