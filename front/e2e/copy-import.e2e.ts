import { expect, test } from '@playwright/test'
import { expectAccessible, login, SEED_PASSWORD } from './helpers'

// Copy of an order and import of products (P12, P14: G5, G6), parity flag on. This referent is used in no other test.
const REFERENT = 'ines.cazal@example.org'
test.slow()

test('a referent copies an order, then imports a product of another one', async ({ page }) => {
  await login(page, REFERENT, SEED_PASSWORD)
  await expect(page).toHaveURL('/')
  const headers = { Origin: new URL(page.url()).origin }
  const { items } = (await (await page.request.get('/api/network/page/1?scope=manage')).json()) as {
    items: { id: number }[]
  }
  const name = `Ancienne ${Date.now()}`
  const created = await page.request.post(`/api/network/${items[0]!.id}/delivery`, {
    headers,
    data: { name },
  })
  const { id } = (await created.json()) as { id: number }
  for (const [product, quota] of [
    ['Pommes', '10'],
    ['Miel', null],
  ])
    await page.request.post(`/api/delivery/${id}/product`, {
      headers,
      data: { name: product, priceCents: 250, unit: 'kg', quota },
    })

  await page.goto(`/commandes/${id}`)
  await expect(page.getByRole('heading', { name: 'Copier cette commande' })).toBeVisible()
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Créer la copie' }).click()
  await expect(page).not.toHaveURL(`/commandes/${id}`)
  await expect(page.getByRole('heading', { name: 'État : En préparation' })).toBeVisible()
  await expect(page.getByLabel(/^Nom/)).toHaveValue(name)

  await page.getByRole('link', { name: 'Gérer les produits' }).click()
  const names = page.getByRole('main').getByRole('heading', { level: 3 })
  await expect(names).toHaveText(['Pommes', 'Miel'])
  await expect(page.getByText('Sans quota')).toHaveCount(2)

  await page.getByRole('link', { name: "Importer des produits d'une autre commande" }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Importer des produits')
  await page.getByRole('button', { name: `Voir les produits de ${name}` }).click()
  await expect(page.getByLabel(/^Pommes/)).toBeChecked()
  await page.getByLabel(/^Pommes/).uncheck()
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Importer les produits cochés' }).click()
  await expect(names).toHaveText(['Pommes', 'Miel', 'Miel'])
})
