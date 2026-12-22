import { expect, test } from '@playwright/test'
import { expectAccessible, login, SEED_PASSWORD } from './helpers'

// Logged-in home page (P27: C1), parity flag on. This referent is used in no other test.
const REFERENT = 'manon.bordes@example.org'
test.slow()

test('the home page shows my networks, their open orders and the other networks', async ({
  page,
}) => {
  await login(page, REFERENT, SEED_PASSWORD)
  await expect(page).toHaveURL('/')
  const headers = { Origin: new URL(page.url()).origin }
  const me = (await (await page.request.get('/api/auth/me')).json()) as {
    memberships: { networkId: number; networkName: string }[]
  }
  const { networkId, networkName } = me.memberships[0]!
  const mine = page.getByRole('region', { name: 'Mes réseaux' })
  const others = page.getByRole('region', { name: 'Autres réseaux' })
  await expect(mine.getByText('Aucune commande ouverte')).toBeVisible()

  const post = async (path: string, data: object) => {
    const response = await page.request.post(`/api${path}`, { headers, data })
    expect(response.ok(), `${path} : ${response.status()}`).toBe(true)
    return (await response.json()) as { id: number }
  }
  const { id } = await post(`/network/${networkId}/delivery`, { name: `Accueil ${Date.now()}` })
  await post(`/delivery/${id}/product`, { name: 'Pommes', priceCents: 250, unit: 'kg' })
  await post(`/delivery/${id}/state`, { state: 'OPEN' })
  await page.reload()
  await expect(mine.getByText('1 commande ouverte', { exact: true })).toBeVisible()
  await expect(mine.getByRole('link', { name: networkName })).toBeVisible()
  await expect(others.getByRole('listitem').first()).toBeVisible()
  await expect(others.getByRole('link', { name: networkName })).toHaveCount(0)
  await expectAccessible(page)

  await mine.getByRole('link', { name: 'Voir les commandes en cours' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mes commandes')

  // Leaves the network as it was: another try of this test starts with no open order.
  const removed = await page.request.delete(`/api/delivery/${id}`, { headers })
  expect(removed.ok()).toBe(true)
})
