import type { AuthMeDto } from './types/AuthMeDto'

/** What a page or a button needs (ADR 0005, section 7). The back checks it again on each call. */
export type Permission =
  'session' | 'createNetwork' | 'editNetwork' | 'deleteNetwork' | 'manageUsers'

declare module 'vue-router' {
  interface RouteMeta {
    parity?: boolean
    permission?: Permission
  }
}

export function can(user: AuthMeDto | null, permission: Permission, networkId?: number): boolean {
  if (!user) return false
  if (permission === 'session') return true
  // shortcut: a regional admin passes for every network; the back answers 403 out of their regions. Upgrade when the network DTO carries its region (T22).
  if (user.globalRole === 'NATIONAL_ADMIN' || user.globalRole === 'REGIONAL_ADMIN') return true
  return (
    permission === 'editNetwork' &&
    user.memberships.some((m) => m.networkId === networkId && m.roles.includes('REFERENT'))
  )
}
