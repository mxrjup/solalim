import type { AuthMeDto } from './types/AuthMeDto'

/** What a page or a button needs (ADR 0005, section 7). The back checks it again on each call. */
export type Permission =
  | 'session'
  | 'createNetwork'
  | 'editNetwork'
  | 'deleteNetwork'
  | 'manageUsers'
  | 'readJournal'
  | 'readRanking'
  | 'answerCandidacies'
  | 'editPages'
  | 'dashboard'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    parity?: boolean
    permission?: Permission
  }
}

/**
 * `regionCode`: INSEE code of the network's region; null for a network without commune; left
 * out when unknown (the router knows only the id): then a regional admin passes and the back
 * answers 403 out of their regions.
 */
export function can(
  user: AuthMeDto | null,
  permission: Permission,
  networkId?: number,
  regionCode?: string | null,
): boolean {
  if (!user) return false
  if (permission === 'session') return true
  if (user.globalRole === 'NATIONAL_ADMIN') return true
  // The action log (ADR 0005, section 8), the ranking (A8) and the content pages (A9) are national only.
  if (['readJournal', 'readRanking', 'editPages'].includes(permission)) return false
  // One page for all the networks one manages: any admin, or a referent of any network.
  if (permission === 'answerCandidacies')
    return (
      user.globalRole === 'REGIONAL_ADMIN' ||
      user.memberships.some((m) => m.roles.includes('REFERENT'))
    )
  // The dashboard: the same people, and the producers for their own deliveries (P1).
  if (permission === 'dashboard')
    return (
      user.globalRole === 'REGIONAL_ADMIN' ||
      user.memberships.some((m) => m.roles.includes('REFERENT') || m.roles.includes('PRODUCER'))
    )
  const referent =
    permission === 'editNetwork' &&
    user.memberships.some((m) => m.networkId === networkId && m.roles.includes('REFERENT'))
  if (user.globalRole !== 'REGIONAL_ADMIN') return referent
  if (permission === 'createNetwork' || regionCode === undefined) return true
  return referent || user.regions.some((r) => r.code === regionCode)
}
