import { describe, expect, it } from 'vitest'
import type { RouteLocationNormalized, RouteRecordRaw } from 'vue-router'
import { checkAccess, createRouter, routes, visibleRoutes } from '../router'
import type { Permission } from '@/modules/auth/permissions'
import { user } from '@/modules/auth/__tests__/fixtures'
import { useAuthStore } from '@/modules/auth/store'
import { createPinia, setActivePinia } from 'pinia'

const mvp: RouteRecordRaw = { path: '/network', component: {} }
const parity: RouteRecordRaw = { path: '/commandes', component: {}, meta: { parity: true } }

describe('visibleRoutes', () => {
  it('drops parity pages when the flag is off', () => {
    expect(visibleRoutes([mvp, parity], false)).toEqual([mvp])
  })

  it('drops nested parity pages too', () => {
    const parent: RouteRecordRaw = { path: '/admin', component: {}, children: [mvp, parity] }
    expect(visibleRoutes([parent], false)).toEqual([{ ...parent, children: [mvp] }])
  })

  it('keeps parity pages when the flag is on', () => {
    expect(visibleRoutes([mvp, parity], true)).toEqual([mvp, parity])
  })
})

describe('checkAccess', () => {
  const page = (path: string, permission?: Permission, id?: string) =>
    ({
      path,
      fullPath: path,
      params: id ? { id } : {},
      meta: permission ? { permission } : {},
    }) as unknown as RouteLocationNormalized

  it('opens a page without permission to everybody', () => {
    expect(checkAccess(page('/network'), null)).toBeUndefined()
  })

  it('sends a visitor to the login page, then back to the page asked for', () => {
    expect(checkAccess(page('/network/create', 'createNetwork'), null)).toEqual({
      path: '/connexion',
      query: { redirect: '/network/create' },
    })
  })

  it('sends an account without the right to the 403 page', () => {
    expect(checkAccess(page('/network/create', 'createNetwork'), user())).toBe('/interdit')
    const referent = user('NONE', [{ networkId: 3, roles: ['REFERENT'] }])
    expect(checkAccess(page('/network/3/edit', 'editNetwork', '3'), referent)).toBeUndefined()
    expect(checkAccess(page('/network/4/edit', 'editNetwork', '4'), referent)).toBe('/interdit')
  })

  it('sends a temporary password to the password page first', () => {
    const temp = { ...user('NATIONAL_ADMIN'), mustChangePassword: true }
    expect(checkAccess(page('/network'), temp)).toBe('/mot-de-passe')
    expect(checkAccess(page('/mot-de-passe', 'session'), temp)).toBeUndefined()
    expect(checkAccess(page('/connexion'), temp)).toBeUndefined()
    expect(checkAccess(page('/password/reset'), temp)).toBeUndefined()
  })
})

describe('page titles (RGAA 8.6)', () => {
  it('gives every page its own title', () => {
    const titles = routes.filter((r) => !r.redirect).map((r) => r.meta?.title)
    expect(titles.every(Boolean)).toBe(true)
    expect(new Set(titles).size).toBe(titles.length)
  })

  it('sets the title of the page shown, not of the page asked for', async () => {
    setActivePinia(createPinia())
    const auth = useAuthStore()
    auth.isLoaded = true
    const router = createRouter()
    await router.push('/aide')
    expect(document.title).toBe('Aide, Solalim')
    await router.push('/comptes')
    expect(document.title).toBe('Connexion, Solalim')
  })
})
