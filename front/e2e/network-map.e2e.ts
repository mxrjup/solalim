import { expect, test } from '@playwright/test'
import { expectAccessible } from './helpers'

// T33c on the whole stack: the map and its text alternative, the list of the same networks.
// A 1 x 1 PNG served in place of OpenStreetMap: the test does not depend on an outside server.
const TILE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

test('the map shows the seeded networks and its list gives the same ones', async ({ page }) => {
  let tiles = 0
  await page.route('https://tile.openstreetmap.org/**', (route) => {
    tiles++
    return route.fulfill({ contentType: 'image/png', body: TILE })
  })
  const points = (await (await page.request.get('/api/network/map')).json()) as {
    id: number
    name: string
  }[]
  expect(points.length).toBeGreaterThan(0)

  await page.goto('/carte')
  // Other test files may create a network meanwhile (parallel workers): the page must agree with
  // itself (status, list, circles), and show a network of the seed.
  const status = page.getByRole('main').getByRole('status')
  await expect(status).toHaveText(/^\d+ réseaux?( et \d+ producteurs?)? sur la carte\.$/)
  const [count = 0, producers = 0] = (await status.textContent())!.match(/\d+/g)!.map(Number)
  // The list: one link per network of the map, usable without the map.
  const list = page.getByRole('region', { name: 'Liste des réseaux de la carte' })
  await expect(list.getByRole('link')).toHaveCount(count)
  const first = list.locator(`a[href="/network/${points[0]!.id}"]`)
  await expect(first).toHaveText(points[0]!.name)
  // RGESN 4.5: nothing is asked from OpenStreetMap before the click.
  expect(tiles).toBe(0)
  await expectAccessible(page)

  await page.getByRole('button', { name: 'Afficher la carte' }).click()
  const map = page.getByRole('region', { name: 'Carte des réseaux' })
  await expect(map).toBeFocused()
  // One circle per network and per producer (Leaflet circleMarker: an SVG path).
  await expect(map.locator('path.leaflet-interactive')).toHaveCount(count + producers)
  await expect.poll(() => tiles).toBeGreaterThan(0)
  await expect(page.getByRole('button', { name: 'Zoomer', exact: true })).toBeVisible()
  await expectAccessible(page)

  // A link of the list opens the network.
  await first.click()
  await expect(page).toHaveURL(`/network/${points[0]!.id}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(points[0]!.name)
})
