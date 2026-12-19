import { expect, test } from '@playwright/test'
import { expectAccessible, login, NATIONAL_ADMIN, SEED_PASSWORD } from './helpers'

// axe-core on each page of the router, on the whole stack. Rule: 0 "serious" or "critical" violation.

const PUBLIC_PAGES = [
  '/',
  '/privacy',
  '/aide',
  '/network',
  '/carte',
  '/connexion',
  '/page-inconnue',
]
const ADMIN_PAGES = ['/comptes', '/comptes/nouveau', '/network/create', '/mot-de-passe']

async function firstNetworkId(page: import('@playwright/test').Page): Promise<number> {
  const { items } = (await (await page.request.get('/api/network/page/1')).json()) as {
    items: { id: number }[]
  }
  return items[0]!.id
}

async function check(page: import('@playwright/test').Page, path: string) {
  await page.goto(path)
  await expect(page.locator('h1')).toBeVisible()
  // Lets the data of the page arrive (lists, map tiles).
  await page.waitForLoadState('networkidle')
  await expectAccessible(page)
}

test('the public pages have no serious accessibility error', async ({ page }) => {
  const id = await firstNetworkId(page)
  for (const path of [...PUBLIC_PAGES, `/network/${id}`]) await check(page, path)
})

test('the admin pages have no serious accessibility error', async ({ page }) => {
  await login(page, NATIONAL_ADMIN, SEED_PASSWORD)
  await expect(page).toHaveURL('/')
  const id = await firstNetworkId(page)
  for (const path of [...ADMIN_PAGES, `/network/${id}/edit`]) await check(page, path)
})
