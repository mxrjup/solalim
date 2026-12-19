import { expect, test } from '@playwright/test'
import {
  expectAccessible,
  login,
  MOCK_EMAIL,
  MOCK_PASSWORD,
  mockApi,
  PASSWORD_FIELD,
} from './helpers'

// T33a against a fake API (page.route): fast, no back needed (npm run e2e:mock). Also run in CI.

test('a user logs in, then logs out', async ({ page }) => {
  await mockApi(page)
  await login(page, MOCK_EMAIL, MOCK_PASSWORD)
  await expect(page).toHaveURL('/')
  const logout = page.getByRole('button', { name: 'Déconnexion' })
  await expect(logout).toBeVisible()
  await logout.click()
  await expect(page).toHaveURL('/connexion')
  await expect(page.getByRole('link', { name: 'Connexion' })).toBeVisible()
})

test('a wrong password shows an error and keeps the visitor logged out', async ({ page }) => {
  await mockApi(page)
  await login(page, MOCK_EMAIL, 'mauvais-mot-de-passe')
  await expect(page.getByRole('alert')).toHaveText('Adresse e-mail ou mot de passe incorrect.')
  await expect(page).toHaveURL('/connexion')
  await expectAccessible(page)
})

test('the login sends back to the page asked before', async ({ page }) => {
  await mockApi(page)
  await page.goto('/mot-de-passe')
  await expect(page).toHaveURL(/\/connexion\?redirect=/)
  await page.getByLabel('Adresse e-mail').fill(MOCK_EMAIL)
  await page.getByLabel(PASSWORD_FIELD).fill(MOCK_PASSWORD)
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await expect(page).toHaveURL('/mot-de-passe')
})

test('a temporary password must be changed before anything else', async ({ page }) => {
  await mockApi(page, { mustChangePassword: true })
  await login(page, MOCK_EMAIL, MOCK_PASSWORD)
  await expect(page).toHaveURL('/mot-de-passe')
  await expect(page.getByText('Votre mot de passe est temporaire.')).toBeVisible()
  await expectAccessible(page)

  // Any other page sends back here.
  await page.getByRole('link', { name: 'Réseaux' }).click()
  await expect(page).toHaveURL('/mot-de-passe')

  await page.getByLabel('Mot de passe actuel').fill(MOCK_PASSWORD)
  await page
    .getByLabel('Nouveau mot de passe (12 caractères au moins)')
    .fill('nouveau-mot-de-passe-12')
  await page.getByLabel('Nouveau mot de passe, une deuxième fois').fill('nouveau-mot-de-passe-12')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByRole('main').getByRole('status')).toHaveText(
    'Votre mot de passe est changé.',
  )
  await expect(page.getByRole('link', { name: "Découvrir l'application" })).toBeVisible()
})

test('two different new passwords are refused', async ({ page }) => {
  await mockApi(page, { mustChangePassword: true })
  await login(page, MOCK_EMAIL, MOCK_PASSWORD)
  await page.getByLabel('Mot de passe actuel').fill(MOCK_PASSWORD)
  await page
    .getByLabel('Nouveau mot de passe (12 caractères au moins)')
    .fill('nouveau-mot-de-passe-12')
  await page.getByLabel('Nouveau mot de passe, une deuxième fois').fill('autre-mot-de-passe-12')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByRole('alert')).toHaveText(
    'Les deux nouveaux mots de passe ne sont pas identiques.',
  )
})
