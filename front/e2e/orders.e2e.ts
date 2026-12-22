import { expect, test } from '@playwright/test'
import { expectAccessible, login, SEED_PASSWORD } from './helpers'

// Orders (P14: G5, G7, G8), parity flag on. This referent is used in no other test.
const REFERENT = 'karim.mansouri@example.org' // Savoie paysanne
test.slow()

test('a referent creates, changes, freezes and deletes an order', async ({ page }) => {
  await login(page, REFERENT, SEED_PASSWORD)
  await expect(page).toHaveURL('/')
  await page.getByRole('link', { name: 'Administration' }).click()
  const card = page.getByRole('region', { name: 'Savoie paysanne' })
  await card.getByRole('button', { name: 'Créer une commande pour Savoie paysanne' }).click()
  await expect(page).toHaveURL(/\/commandes\/\d+$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gérer une commande')
  await expect(page.getByRole('heading', { name: 'État : En préparation' })).toBeVisible()
  await expectAccessible(page)

  const name = `Commande e2e ${Date.now()}`
  const status = page.getByRole('status')
  await page.getByLabel(/^Nom( \*)?$/).fill(name)
  await page.getByLabel('Date de distribution').fill('2027-03-05')
  await page.getByRole('textbox', { name: 'Description' }).fill('Pommes de Savoie')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(status).toHaveText('Commande enregistrée.')

  // Frozen: read only, and the freeze date is filled (G8).
  await page.getByLabel('Nouvel état').selectOption({ label: 'Gelée' })
  await page.getByRole('button', { name: "Changer l'état" }).click()
  await expect(status).toHaveText('État de la commande : Gelée.')
  await expect(page.getByText('Date de distribution : 05/03/2027')).toBeVisible()
  await expect(page.getByText(/^Date de gel : /)).toBeVisible()
  await expect(page.getByText('Pommes de Savoie')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Enregistrer' })).toHaveCount(0)
  await expectAccessible(page)

  // The name on the dashboard opens the order again.
  await page.getByRole('link', { name: "Retour à l'administration" }).click()
  await page.getByRole('link', { name }).click()
  await page.getByRole('button', { name: 'Supprimer la commande' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expectAccessible(page)
  await dialog.getByRole('button', { name: 'Supprimer définitivement' }).click()
  await expect(page).toHaveURL('/administration')
  await expect(page.getByText('Sans achat').or(page.getByText('Aucune commande'))).toBeVisible()
  await expect(page.getByRole('link', { name })).toHaveCount(0)
})
