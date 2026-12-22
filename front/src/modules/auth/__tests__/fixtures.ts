import type { AuthMeDto, GlobalRole, MembershipRole } from '../types/AuthMeDto'

export function user(
  globalRole: GlobalRole = 'NONE',
  memberships: { networkId: number; roles: MembershipRole[] }[] = [],
): AuthMeDto {
  return {
    id: 1,
    email: 'a@example.org',
    firstName: 'Ana',
    lastName: 'Martin',
    globalRole,
    regions: [],
    memberships: memberships.map((m) => ({
      ...m,
      networkName: `Réseau ${m.networkId}`,
      subgroupId: null,
      validFrom: '2026-01-01T00:00:00.000Z',
    })),
    mustChangePassword: false,
  }
}
