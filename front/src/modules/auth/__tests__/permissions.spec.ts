import { describe, expect, it } from 'vitest'
import { can } from '../permissions'
import { user } from './fixtures'

const occitanie = { id: 5, code: '76', name: 'Occitanie', open: true, openedAt: null }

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

  it('lets a national admin create, edit and delete every network', () => {
    const national = user('NATIONAL_ADMIN')
    expect(can(national, 'createNetwork')).toBe(true)
    expect(can(national, 'editNetwork', 9, '11')).toBe(true)
    expect(can(national, 'deleteNetwork', 9, null)).toBe(true)
  })

  it('limits a regional admin to the networks of their regions', () => {
    const regional = { ...user('REGIONAL_ADMIN'), regions: [occitanie] }
    expect(can(regional, 'createNetwork')).toBe(true)
    expect(can(regional, 'editNetwork', 9, '76')).toBe(true)
    expect(can(regional, 'deleteNetwork', 9, '76')).toBe(true)
    expect(can(regional, 'editNetwork', 9, '11')).toBe(false)
    expect(can(regional, 'deleteNetwork', 9, '11')).toBe(false)
    // No commune: outside every region.
    expect(can(regional, 'deleteNetwork', 9, null)).toBe(false)
    // Region unknown (router): the page opens, the back checks.
    expect(can(regional, 'editNetwork', 9)).toBe(true)
  })

  it('lets a regional admin edit a network out of their regions where they are referent', () => {
    const regional = {
      ...user('REGIONAL_ADMIN', [{ networkId: 3, roles: ['REFERENT'] }]),
      regions: [occitanie],
    }
    expect(can(regional, 'editNetwork', 3, '11')).toBe(true)
    expect(can(regional, 'deleteNetwork', 3, '11')).toBe(false)
  })

  it('opens the account pages to national and regional admins only', () => {
    expect(can(user('NATIONAL_ADMIN'), 'manageUsers')).toBe(true)
    expect(can(user('REGIONAL_ADMIN'), 'manageUsers')).toBe(true)
    expect(can(user('NONE', [{ networkId: 3, roles: ['REFERENT'] }]), 'manageUsers')).toBe(false)
    expect(can(null, 'manageUsers')).toBe(false)
  })

  it('opens the pending candidacies to every manager of a network', () => {
    expect(can(user('NATIONAL_ADMIN'), 'answerCandidacies')).toBe(true)
    expect(can(user('REGIONAL_ADMIN'), 'answerCandidacies')).toBe(true)
    expect(can(referentOf3, 'answerCandidacies')).toBe(true)
    expect(can(user('NONE', [{ networkId: 3, roles: ['BUYER'] }]), 'answerCandidacies')).toBe(false)
    expect(can(null, 'answerCandidacies')).toBe(false)
  })

  it('opens the dashboard to managers and producers, not to buyers', () => {
    const member = (role: 'BUYER' | 'PRODUCER') => user('NONE', [{ networkId: 3, roles: [role] }])
    expect(can(user('NATIONAL_ADMIN'), 'dashboard')).toBe(true)
    expect(can(user('REGIONAL_ADMIN'), 'dashboard')).toBe(true)
    expect(can(referentOf3, 'dashboard')).toBe(true)
    expect(can(member('PRODUCER'), 'dashboard')).toBe(true)
    expect(can(member('BUYER'), 'dashboard')).toBe(false)
    expect(can(null, 'dashboard')).toBe(false)
  })

  it('opens the action log to the national admin only', () => {
    expect(can(user('NATIONAL_ADMIN'), 'readRanking')).toBe(true)
    expect(can(user('REGIONAL_ADMIN'), 'readRanking')).toBe(false)
    expect(can(user('NATIONAL_ADMIN'), 'readJournal')).toBe(true)
    expect(can(user('REGIONAL_ADMIN'), 'readJournal')).toBe(false)
    expect(can(user('NONE', [{ networkId: 3, roles: ['REFERENT'] }]), 'readJournal')).toBe(false)
    expect(can(null, 'readJournal')).toBe(false)
  })
})
