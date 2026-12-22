import { describe, expect, it } from 'vitest'
import { hrefOf } from '../href'

describe('hrefOf', () => {
  it.each([
    ['www.civam.org', 'https://www.civam.org'],
    ['http://civam.org/a', 'http://civam.org/a'],
    ['contact@civam.org', 'mailto:contact@civam.org'],
    ['mailto:contact@civam.org', 'mailto:contact@civam.org'],
    ['/pages/mentions-legales', '/pages/mentions-legales'],
    ['//evil.example', undefined],
    ['javascript:alert(1)', undefined],
    ['ftp://x.org', undefined],
    ['deux mots', undefined],
  ])('%s gives %s', (typed, href) => expect(hrefOf(typed)).toBe(href))
})
