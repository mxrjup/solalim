import { expect, test } from '@playwright/test'
import { expectAccessible, login, NATIONAL_ADMIN, SEED_PASSWORD } from './helpers'

// Messages (P22: G15, A5), parity flag on. This referent is used in no other test.
const REFERENT = 'clara.dupuy@example.org'
test.slow()

test('a referent writes, corrects and deletes a message of their network', async ({ page }) => {
  await login(page, REFERENT, SEED_PASSWORD)
  await expect(page).toHaveURL('/')
  const title = `Retrait e2e ${Date.now()}`

  await page.getByRole('link', { name: 'Messages', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Messages')
  // A referent does not write to everybody.
  await expect(page.getByLabel('Titre')).toHaveCount(0)
  await page.getByRole('main').getByRole('listitem').getByRole('link').first().click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Messages du réseau')

  await page.getByLabel('Titre').fill(title)
  await page.getByLabel('Texte').fill('Jeudi à 18 h, à la halle.')
  await page.getByRole('button', { name: 'Publier' }).click()
  await expect(page.getByRole('status')).toHaveText('Message publié.')
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
  await expectAccessible(page)

  await page.getByRole('button', { name: `Modifier ${title}` }).click()
  await page.getByLabel('Texte').fill('Vendredi à 18 h, à la halle.')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByRole('status')).toHaveText('Message modifié.')

  // The message is also in the list of all my networks.
  await page.getByRole('link', { name: 'Messages', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Messages')
  await expect(page.getByText('Vendredi à 18 h, à la halle.')).toBeVisible()

  await page.getByRole('button', { name: `Supprimer ${title}` }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expectAccessible(page)
  await dialog.getByRole('button', { name: 'Supprimer définitivement' }).click()
  await expect(page.getByRole('status')).toHaveText(`Message « ${title} » supprimé.`)
  await expect(page.getByRole('heading', { name: title })).toHaveCount(0)
})

test('the national admin writes to everybody', async ({ page }) => {
  await login(page, NATIONAL_ADMIN, SEED_PASSWORD)
  await expect(page).toHaveURL('/')
  const title = `Info e2e ${Date.now()}`
  await page.getByRole('link', { name: 'Messages', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Écrire à tout le monde' })).toBeVisible()
  await page.getByLabel('Titre').fill(title)
  await page.getByLabel('Texte').fill('Le site ferme lundi.')
  await page.getByRole('button', { name: 'Publier' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: title })).toContainText(
    'À tout le monde',
  )
  await expectAccessible(page)
  await page.getByRole('button', { name: `Supprimer ${title}` }).click()
  await page.getByRole('button', { name: 'Supprimer définitivement' }).click()
  await expect(page.getByRole('heading', { name: title })).toHaveCount(0)
})
