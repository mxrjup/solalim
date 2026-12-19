import { expect, test } from '@playwright/test'
import { expectAccessible, login, NATIONAL_ADMIN, SEED_PASSWORD } from './helpers'

// T33a on the whole stack (real API and database). Few logins: the API allows 5 tries
// per IP and address in 15 minutes (ADR 0005, section 4).

test('the national admin logs in, then logs out', async ({ page }) => {
  await login(page, NATIONAL_ADMIN, SEED_PASSWORD)
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('link', { name: 'Comptes' })).toBeVisible()
  await page.getByRole('button', { name: 'Déconnexion' }).click()
  await expect(page).toHaveURL('/connexion')
  await expect(page.getByRole('link', { name: 'Comptes' })).toHaveCount(0)
  // The session is closed on the server too.
  expect((await page.request.get('/api/auth/me')).status()).toBe(401)
})

test('an unknown account is refused with a French message', async ({ page }) => {
  await login(page, `inconnu-${Date.now()}@example.org`, 'mauvais-mot-de-passe')
  await expect(page.getByRole('alert')).toHaveText('Adresse e-mail ou mot de passe incorrect.')
  await expectAccessible(page)
})

test('a new account changes its temporary password at its first login', async ({
  page,
  baseURL,
}) => {
  // The admin creates the account through the API, with its session cookie.
  await login(page, NATIONAL_ADMIN, SEED_PASSWORD)
  await expect(page).toHaveURL('/')
  const email = `e2e-${Date.now()}@example.org`
  const created = await page.request.post('/api/user', {
    headers: { Origin: new URL(baseURL!).origin },
    data: { email, firstName: 'Léa', lastName: 'Essai' },
  })
  expect(created.status()).toBe(201)
  const { temporaryPassword } = (await created.json()) as { temporaryPassword: string }
  await page.getByRole('button', { name: 'Déconnexion' }).click()
  await expect(page).toHaveURL('/connexion')

  await login(page, email, temporaryPassword)
  await expect(page).toHaveURL('/mot-de-passe')
  await expect(page.getByText('Votre mot de passe est temporaire.')).toBeVisible()
  await page.getByLabel('Mot de passe actuel').fill(temporaryPassword)
  await page.getByLabel('Nouveau mot de passe (12 caractères au moins)').fill('mon-mot-de-passe-12')
  await page.getByLabel('Nouveau mot de passe, une deuxième fois').fill('mon-mot-de-passe-12')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByRole('main').getByRole('status')).toHaveText(
    'Votre mot de passe est changé.',
  )

  // The new password works, the temporary one does not.
  await page.getByRole('button', { name: 'Déconnexion' }).click()
  await expect(page).toHaveURL('/connexion')
  await login(page, email, temporaryPassword)
  await expect(page.getByRole('alert')).toHaveText('Adresse e-mail ou mot de passe incorrect.')
  await login(page, email, 'mon-mot-de-passe-12')
  await expect(page).toHaveURL('/')
})
