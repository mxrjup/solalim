import { describe, expect, it } from 'vitest'
import { can } from '../permissions'
import { user } from './fixtures'

describe('can (ADR 0005, section 7)', () => {
  const referentOf3 = user('NONE', [{ networkId: 3, roles: ['BUYER', 'REFERENT'] }])

  it('gives nothing to a visitor', () => {
    expect(can(null, 'session')).toBe(false)
    expect(can(null, 'editNetwork', 3)).toBe(false)
  })

  it('gives a session page to any account', () => {
    expect(can(user(), 'session')).toBe(true)
  })

  it('lets a referent edit only their networks, never create or delete', () => {
    expect(can(referentOf3, 'editNetwork', 3)).toBe(true)
    expect(can(referentOf3, 'editNetwork', 4)).toBe(false)
    expect(can(referentOf3, 'createNetwork')).toBe(false)
    expect(can(referentOf3, 'deleteNetwork')).toBe(false)
    expect(can(user('NONE', [{ networkId: 3, roles: ['BUYER'] }]), 'editNetwork', 3)).toBe(false)
  })

  it('lets regional and national admins create, edit and delete', () => {
    for (const role of ['REGIONAL_ADMIN', 'NATIONAL_ADMIN'] as const) {
      expect(can(user(role), 'createNetwork')).toBe(true)
      expect(can(user(role), 'editNetwork', 9)).toBe(true)
      expect(can(user(role), 'deleteNetwork')).toBe(true)
    }
  })

  it('opens the account pages to national and regional admins only', () => {
    expect(can(user('NATIONAL_ADMIN'), 'manageUsers')).toBe(true)
    expect(can(user('REGIONAL_ADMIN'), 'manageUsers')).toBe(true)
    expect(can(user('NONE', [{ networkId: 3, roles: ['REFERENT'] }]), 'manageUsers')).toBe(false)
    expect(can(null, 'manageUsers')).toBe(false)
  })
})
