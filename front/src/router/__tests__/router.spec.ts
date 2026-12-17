import { describe, expect, it } from 'vitest'
import type { RouteRecordRaw } from 'vue-router'
import { visibleRoutes } from '../router'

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
