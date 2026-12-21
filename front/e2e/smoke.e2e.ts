import { expect, test } from '@playwright/test'

// Proves the stack answers end to end: nginx, front build, back, database with the seed.
test('the home page loads with no uncaught error', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const response = await page.goto('/')
  expect(response?.ok()).toBe(true)
  await expect(page.locator('header')).toBeVisible()
  expect(errors).toEqual([])
})

test('the API answers through nginx with the seeded data', async ({ request }) => {
  expect((await request.get('/api/health')).ok()).toBe(true)
  const regions = await (await request.get('/api/region')).json()
  expect(regions).toHaveLength(18)
  const page = await (await request.get('/api/network/page/1')).json()
  expect(page.total).toBeGreaterThan(0)
})

test('the network list shows the seeded networks', async ({ page }) => {
  await page.goto('/network')
  await expect(page.getByRole('status')).toContainText(/[1-9]\d* réseaux?/)
  await expect(page).toHaveTitle('Liste des réseaux, Solalim')
  await page.getByRole('link', { name: 'Voir les détails' }).first().click()
  const heading = page.getByRole('heading', { level: 1 })
  await expect(heading).not.toHaveText('Liste des réseaux')
  await expect(page).toHaveTitle(`${await heading.textContent()}, Solalim`)
})
