import { afterEach, describe, expect, it, vi } from 'vitest'

describe('parityEnabled', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it.each([
    [undefined, false],
    ['false', false],
    ['TRUE', false],
    ['true', true],
  ])('VITE_FEATURE_PARITE=%s gives %s', async (value, expected) => {
    vi.stubEnv('VITE_FEATURE_PARITE', value)
    const { parityEnabled } = await import('../features')
    expect(parityEnabled).toBe(expected)
  })
})
