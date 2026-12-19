import { gzipSync } from 'node:zlib'
import { expect, test, type Page } from '@playwright/test'
import { login, SEED_PASSWORD } from './helpers'

// T53 (RGESN 6.1, 6.2, NumÉcoDiag 1.11): budget per page, docs/qualite/eco-conception.md.
// Weight = gzip level 6 of the text files and real size of the images, whatever the server sends,
// so the test gives the same result with nginx (CI) and without (npm run e2e:local).
const MAX_KB = 250
const MAX_REQUESTS = 30
// Map tiles come from OpenStreetMap: neither counted nor weighed (section "Budget par page").
const isTile = (url: string) => url.includes('tile.openstreetmap.org')
// Not admin.occitanie: accessibility.e2e.ts uses its login tries (5 per 15 minutes, ADR 0006).
const REGIONAL_ADMIN = 'admin.nouvelle-aquitaine@example.org'

test.slow()

async function measure(page: Page, path: string, afterLoad?: () => Promise<void>) {
  const sizes: Promise<number>[] = []
  const onResponse = (response: import('@playwright/test').Response) => {
    if (isTile(response.url())) return
    const type = response.headers()['content-type'] ?? ''
    const text = /javascript|css|html|json|svg|text/.test(type)
    sizes.push(
      response
        .body()
        .then((body) => (text ? gzipSync(body, { level: 6 }).length : body.length))
        // A redirect or an aborted request has no body: it still counts as a request.
        .catch(() => 0),
    )
  }
  page.on('response', onResponse)
  await page.goto(path)
  await expect(page.locator('h1')).toBeVisible()
  await afterLoad?.()
  await page.waitForLoadState('networkidle')
  page.off('response', onResponse)
  const kb = (await Promise.all(sizes)).reduce((a, b) => a + b, 0) / 1024
  console.log(`${path} : ${sizes.length} requêtes, ${Math.round(kb)} Ko compressés`)
  expect.soft(kb, `${path} : poids compressé en Ko`).toBeLessThanOrEqual(MAX_KB)
  expect.soft(sizes.length, `${path} : nombre de requêtes`).toBeLessThanOrEqual(MAX_REQUESTS)
}

test('each public page stays within the eco-design budget', async ({ page }) => {
  const { items } = (await (await page.request.get('/api/network/page/1')).json()) as {
    items: { id: number }[]
  }
  for (const path of ['/', '/network', `/network/${items[0]!.id}`, '/connexion', '/aide'])
    await measure(page, path)
  // The map with Leaflet loaded, after the click.
  await measure(page, '/carte', () =>
    page.getByRole('button', { name: 'Afficher la carte' }).click(),
  )
})

test('the account list stays within the eco-design budget', async ({ page }) => {
  await login(page, REGIONAL_ADMIN, SEED_PASSWORD)
  await expect(page).toHaveURL('/')
  await measure(page, '/comptes')
})
