import { expect, test } from '@playwright/test'
import { expectAccessible, login, SEED_PASSWORD } from './helpers'

// Products of an order (P14: G6, P3), parity flag on. This referent is used in no other test.
const REFERENT = 'antoine.serre@example.org'
test.slow()

test('a referent adds, orders, changes and deletes the products of an order', async ({ page }) => {
  await login(page, REFERENT, SEED_PASSWORD)
  await expect(page).toHaveURL('/')
  await page.getByRole('link', { name: 'Administration' }).click()
  await page
    .getByRole('button', { name: /^Créer une commande/ })
    .first()
    .click()
  await page.getByRole('link', { name: 'Gérer les produits' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Produits de la commande')
  await expect(page.getByText('Aucun produit.')).toBeVisible()

  const status = page.getByRole('status')
  const names = page.getByRole('main').getByRole('heading', { level: 3 })
  await page.getByLabel(/^Nom/).fill('Pommes')
  await page.getByLabel(/^Prix/).fill('2,50')
  await page.getByLabel(/^Unité/).fill('0,5 kg')
  // A wide picture made in the browser: the page cuts and reduces it before sending it.
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1600
    canvas.height = 900
    const context = canvas.getContext('2d')!
    context.fillStyle = '#4f7100'
    context.fillRect(0, 0, 1600, 900)
    return canvas.toDataURL('image/png').split(',')[1]!
  })
  await page.getByLabel(/^Image/).setInputFiles({
    name: 'pommes.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  })
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await expect(status).toHaveText('Produit « Pommes » ajouté.')
  await expect(page.getByText('2,50 € par unité (500g)')).toBeVisible()
  await expect(page.getByText('Poids : 0,5 kg')).toBeVisible()
  await expect(page.getByRole('main').locator('img')).toHaveJSProperty('naturalWidth', 600)

  await page.getByLabel(/^Nom/).fill('Miel')
  await page.getByLabel(/^Prix/).fill('7')
  await page.getByLabel(/^Unité/).fill('pot')
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await expect(names).toHaveText(['Pommes', 'Miel'])
  await expectAccessible(page)

  await page.getByRole('button', { name: 'Monter Miel' }).click()
  await expect(names).toHaveText(['Miel', 'Pommes'])
  await expect(page.getByRole('button', { name: 'Descendre Miel' })).toBeFocused()

  await page.getByRole('button', { name: 'Modifier Miel' }).click()
  await page.getByLabel(/^Quota/).fill('12,5')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByText('Quota : 12,5, reste 12,5')).toBeVisible()

  await page.getByRole('button', { name: 'Supprimer Miel' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expectAccessible(page)
  await dialog.getByRole('button', { name: 'Supprimer définitivement' }).click()
  await expect(names).toHaveText(['Pommes'])

  const delivery = page.url().replace(/\/produits$/, '')
  await page.goto(delivery)
  await page.getByRole('link', { name: 'Prévisualiser la commande' }).click()
  await expect(page.getByText(/^Prévisualisation :/)).toBeVisible()
  await expect(names).toHaveText(['Pommes'])
  await expect(page.getByRole('main').getByRole('textbox')).toHaveCount(0)
  await expectAccessible(page)
  await page.getByRole('link', { name: 'Retour à la gestion de la commande' }).click()
  await expect(page).toHaveURL(delivery)
})
