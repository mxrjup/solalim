import { expect, test } from '@playwright/test'
import { expectAccessible, login, SEED_PASSWORD } from './helpers'

// axe-core on each page of the router, on the whole stack. Rule: 0 "serious" or "critical" violation.
// A regional admin, not the national one: login.e2e.ts uses its 5 tries per 15 minutes (ADR 0006).
const REGIONAL_ADMIN = 'admin.occitanie@example.org'

// Up to 8 pages per test.
test.slow()

const PUBLIC_PAGES = ['/', '/privacy', '/mentions-legales', '/aide', '/network', '/carte', '/connexion']
const ADMIN_PAGES = ['/comptes', '/comptes/nouveau', '/network/create', '/mot-de-passe']

async function firstNetworkId(page: import('@playwright/test').Page): Promise<number> {
  const { items } = (await (await page.request.get('/api/network/page/1')).json()) as {
    items: { id: number }[]
  }
  return items[0]!.id
}

async function check(page: import('@playwright/test').Page, path: string) {
  await page.goto(path)
  // No redirect (login, forbidden page): the page itself is checked.
  await expect(page).toHaveURL(path)
  await expect(page.locator('h1')).toBeVisible()
  // Lets the data of the page arrive (lists, map tiles). shortcut: capped at 10 s, so that a slow
  // tile server cannot hang the test; wait for a precise element if a page needs its data checked.
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {})
  await expectAccessible(page)
}

test('the public pages have no serious accessibility error', async ({ page }) => {
  const id = await firstNetworkId(page)
  for (const path of [...PUBLIC_PAGES, `/network/${id}`]) await check(page, path)
})

test('the admin pages have no serious accessibility error', async ({ page }) => {
  await login(page, REGIONAL_ADMIN, SEED_PASSWORD)
  await expect(page).toHaveURL('/')
  const id = await firstNetworkId(page)
  for (const path of [...ADMIN_PAGES, `/network/${id}/edit`]) await check(page, path)
})

// RGAA 12.7: the first stop of the keyboard is the skip link, which moves the focus to <main>.
test('the skip link is the first tab stop and moves the focus to the main content', async ({
  page,
}) => {
  await page.goto('/privacy')
  await expect(page.locator('h1')).toBeVisible()
  await page.keyboard.press('Tab')
  const link = page.getByRole('link', { name: 'Aller au contenu' })
  await expect(link).toBeFocused()
  await expect(link).toBeInViewport()
  await page.keyboard.press('Enter')
  await expect(page.locator('main#contenu')).toBeFocused()
})
