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
  const points = (await (await page.request.get('/api/network/map')).json()) as { name: string }[]
  expect(points.length).toBeGreaterThan(0)

  await page.goto('/carte')
  await expect(page.getByRole('status')).toHaveText(`${points.length} réseaux sur la carte.`)
  // The list: one link per network of the map, usable without the map.
  const list = page.getByRole('region', { name: 'Liste des réseaux de la carte' })
  await expect(list.getByRole('link')).toHaveCount(points.length)
  await expect(list.getByRole('link', { name: points[0]!.name, exact: true })).toBeVisible()
  // RGESN 4.5: nothing is asked from OpenStreetMap before the click.
  expect(tiles).toBe(0)
  await expectAccessible(page)

  await page.getByRole('button', { name: 'Afficher la carte' }).click()
  const map = page.getByRole('region', { name: 'Carte des réseaux' })
  await expect(map).toBeFocused()
  // One circle per network (Leaflet circleMarker: an SVG path).
  await expect(map.locator('path.leaflet-interactive')).toHaveCount(points.length)
  await expect.poll(() => tiles).toBeGreaterThan(0)
  await expect(page.getByRole('button', { name: 'Zoomer', exact: true })).toBeVisible()
  await expectAccessible(page)

  // A link of the list opens the network.
  await list.getByRole('link', { name: points[0]!.name, exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(points[0]!.name)
})
