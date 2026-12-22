import { expect, test } from '@playwright/test'
import { expectAccessible, login, SEED_PASSWORD } from './helpers'

// Admin dashboard (P13: G1), parity flag on. This admin is used in no other test.
const NA_ADMIN = 'admin.nouvelle-aquitaine@example.org'
test.slow()

test('a regional admin sees the running deliveries of the networks of the region', async ({
  page,
}) => {
  await login(page, NA_ADMIN, SEED_PASSWORD)
  await expect(page).toHaveURL('/')
  const { items } = (await (await page.request.get('/api/network/page/1?scope=manage')).json()) as {
    items: { id: number; name: string }[]
  }
  const network = items[0]!
  const headers = { Origin: new URL(page.url()).origin }
  const created = await page.request.post(`/api/network/${network.id}/delivery`, {
    headers,
    data: { name: 'Commande e2e', freezeDate: '2027-03-01' },
  })
  const { id } = (await created.json()) as { id: number }
  try {
    await page.getByRole('link', { name: 'Administration' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Administration')
    const card = page.getByRole('region', { name: network.name })
    await expect(card.getByText('Commande e2e : En préparation')).toBeVisible()
    await expect(card.getByText('Commander avant le 01/03/2027')).toBeVisible()
    await expect(card.getByText('Sans achat')).toBeVisible()
    await expectAccessible(page)
    await card.getByRole('link', { name: `Membres de ${network.name}` }).click()
    await expect(page).toHaveURL(`/network/${network.id}/membres`)
  } finally {
    await page.request.delete(`/api/delivery/${id}`, { headers })
  }
})
