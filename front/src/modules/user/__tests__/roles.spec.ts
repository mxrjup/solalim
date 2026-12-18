import { describe, expect, it } from 'vitest'
import { roleOf, scopeOf, stateOf } from '../roles'
import { user } from '@/modules/auth/__tests__/fixtures'
import type { UserDto } from '../types'

const account = (base: ReturnType<typeof user>, extra: Partial<UserDto> = {}): UserDto => ({
  ...base,
  active: true,
  createdAt: '2026-12-18T00:00:00.000Z',
  lastLoginAt: null,
  temporaryPasswordExpiresAt: null,
  ...extra,
})

describe('roles of the account list', () => {
  it('names the role and the scope of each kind of account', () => {
    const national = account(user('NATIONAL_ADMIN'))
    expect([roleOf(national), scopeOf(national)]).toEqual(['Admin national', 'Toute la France'])
    const buyer = account(user('NONE', [{ networkId: 2, roles: ['BUYER'] }]))
    expect([roleOf(buyer), scopeOf(buyer)]).toEqual(['Membre', 'Réseau 2'])
    const alone = account(user())
    expect([roleOf(alone), scopeOf(alone)]).toEqual(['Membre', '—'])
  })

  it('says the state: stopped first, then a waiting temporary password', () => {
    const base = user()
    expect(stateOf(account(base))).toBe('Actif')
    expect(stateOf(account(base, { temporaryPasswordExpiresAt: '2026-12-25' }))).toBe(
      'Mot de passe temporaire',
    )
    expect(
      stateOf(account(base, { active: false, temporaryPasswordExpiresAt: '2026-12-25' })),
    ).toBe('Désactivé')
  })
})
