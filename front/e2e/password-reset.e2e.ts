import { expect, test } from '@playwright/test'
import { expectAccessible } from './helpers'

// Forgotten password (P26: V6), parity flag on. Nobody reads the e-mail here: the two answers of the API are
// simulated. The back has its own HTTP tests.
const PASSWORD = 'nouveau-mot-de-passe-12'

test('a visitor asks for a link, then chooses a new password with it', async ({ page }) => {
  await page.route('**/api/auth/password/forgot', (route) => route.fulfill({ status: 204 }))
  await page.goto('/connexion')
  await page.getByRole('link', { name: 'Mot de passe oublié ?' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mot de passe oublié')
  await expectAccessible(page)
  await page.getByLabel(/^Adresse e-mail/).fill('ana.martin@example.org')
  await page.getByRole('button', { name: 'Recevoir un lien' }).click()
  const status = page.getByRole('main').getByRole('status')
  await expect(status).toContainText('Demande reçue.')
  await expect(status).toBeFocused()
  await expectAccessible(page)

  let used = false
  await page.route('**/api/auth/password/reset', (route) => {
    const first = !used
    used = true
    return first
      ? route.fulfill({ status: 204 })
      : route.fulfill({ status: 400, json: { statusCode: 400, code: 'RESET_LINK_INVALID' } })
  })
  const choose = async (token: string) => {
    await page.goto(`/password/reset#token=${token.repeat(43)}`)
    await page.getByLabel(/^Nouveau mot de passe \(/).fill(PASSWORD)
    await page.getByLabel(/^Nouveau mot de passe, une deuxième fois/).fill(PASSWORD)
    await expect(page).toHaveURL('/password/reset')
  }
  await choose('a')
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(status).toHaveText('Votre mot de passe est changé. Vous pouvez vous connecter.')

  // A link already used, opened in the same tab.
  await choose('b')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(status).toContainText('Ce lien ne marche pas')
  await expectAccessible(page)
  await page.getByRole('link', { name: 'demandez un nouveau lien' }).click()
  await expect(page).toHaveURL('/mot-de-passe-oublie')
})
