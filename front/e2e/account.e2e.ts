import { expect, test } from '@playwright/test'
import { expectAccessible, login } from './helpers'

// My account (P07: C11, C12, C13), parity flag on. The test uses its own new account.
test.slow()

test('a member changes their details, then closes the account', async ({ page }) => {
  const email = `max.e2e.${Date.now()}@example.org`
  const password = 'un-mot-de-passe-e2e'
  await page.goto('/')
  const registered = await page.request.post('/api/auth/register', {
    headers: { Origin: new URL(page.url()).origin },
    data: { firstName: 'Max', lastName: 'Test', email, phone: '', password },
  })
  expect(registered.ok()).toBe(true)
  await page.reload()

  await page.getByRole('link', { name: 'Mon compte' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mon compte')
  await expect(page.getByText(email)).toBeVisible()
  await page.getByLabel(/^Téléphone/).fill('abc')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByRole('alert')).toHaveText('Téléphone : format invalide.')
  await expectAccessible(page)
  await page.getByLabel(/^Téléphone/).fill('06 12 34 56 78')
  await page.getByLabel(/^Prénom/).fill('Maxime')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByText('Vos informations sont enregistrées.')).toBeFocused()
  await page.reload()
  await expect(page.getByLabel(/^Prénom/)).toHaveValue('Maxime')
  await expect(page.getByLabel(/^Téléphone/)).toHaveValue('06 12 34 56 78')
  await expect(page.getByRole('link', { name: 'Changer mon mot de passe' })).toBeVisible()

  // Escape keeps the account and gives the focus back.
  const close = page.getByRole('button', { name: 'Fermer mon compte' })
  await close.click()
  await expect(page.getByRole('dialog', { name: 'Fermer votre compte ?' })).toBeVisible()
  await expectAccessible(page)
  await page.keyboard.press('Escape')
  await expect(close).toBeFocused()
  await close.click()
  await page.getByRole('button', { name: 'Confirmer la fermeture' }).click()
  await expect(page.getByText('Votre compte est fermé. Vous êtes déconnecté.')).toBeFocused()
  await expect(page.getByRole('link', { name: 'Connexion' })).toBeVisible()
  await expectAccessible(page)

  await login(page, email, password)
  await expect(page.getByRole('alert')).toHaveText('Adresse e-mail ou mot de passe incorrect.')
})
