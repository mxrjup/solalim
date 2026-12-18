import type { GlobalRole } from '@/modules/auth/types/AuthMeDto'
import type { UserDto } from './types'

export const ROLE_LABELS: Record<GlobalRole, string> = {
  NONE: 'Aucun rôle global',
  REGIONAL_ADMIN: 'Admin régional',
  NATIONAL_ADMIN: 'Admin national',
}

/** The short text of the "Rôle" column: global role, else referent, else member. */
export function roleOf(user: UserDto): string {
  if (user.globalRole !== 'NONE') return ROLE_LABELS[user.globalRole]
  return user.memberships.some((m) => m.roles.includes('REFERENT')) ? 'Référent' : 'Membre'
}

/** Regions of an admin, else the networks of the account. */
export function scopeOf(user: UserDto): string {
  if (user.globalRole === 'REGIONAL_ADMIN') return user.regions.map((r) => r.name).join(', ')
  if (user.globalRole === 'NATIONAL_ADMIN') return 'Toute la France'
  return user.memberships.map((m) => m.networkName).join(', ') || '—'
}

export function stateOf(user: UserDto): string {
  if (!user.active) return 'Désactivé'
  return user.temporaryPasswordExpiresAt ? 'Mot de passe temporaire' : 'Actif'
}
