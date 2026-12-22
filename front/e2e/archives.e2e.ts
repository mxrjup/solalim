import { expect, test } from '@playwright/test'
import { expectAccessible, login, SEED_PASSWORD } from './helpers'

// Order archives (P20: G10), parity flag on. This referent is used in no other test.
const REFERENT = 'maxime.gaillard@example.org' // Paniers du Grésivaudan
test.slow()

test('a referent reads the archives and deletes the orders without purchase', async ({ page }) => {
  await login(page, REFERENT, SEED_PASSWORD)
  await expect(page).toHaveURL('/')
  const { items } = (await (await page.request.get('/api/network/page/1?scope=manage')).json()) as {
    items: { id: number; name: string }[]
  }
  const network = items[0]!
  const headers = { Origin: new URL(page.url()).origin }
  const name = `Archive e2e ${Date.now()}`
  const created = await page.request.post(`/api/network/${network.id}/delivery`, {
    headers,
    data: { name, distributionDate: '2027-03-05' },
  })
  const { id } = (await created.json()) as { id: number }
  await page.request.post(`/api/delivery/${id}/state`, { headers, data: { state: 'TERMINATED' } })

  await page.goto('/administration')
  await page.getByRole('link', { name: `Archives des commandes de ${network.name}` }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Archives des commandes')
  await expect(page.getByRole('link', { name })).toBeVisible()
  await expect(page.getByText('Distribution le 05/03/2027')).toBeVisible()
  await expectAccessible(page)

  await page.getByRole('button', { name: 'Supprimer les commandes sans achat' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expectAccessible(page)
  await dialog.getByRole('button', { name: 'Supprimer définitivement' }).click()
  await expect(page.getByRole('status')).toHaveText(/commandes? supprimées?\./)
  await expect(page.getByText('Aucune commande terminée.')).toBeVisible()
})
