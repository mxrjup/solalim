import { expect, test } from '@playwright/test'
import { expectAccessible, login, SEED_PASSWORD } from './helpers'

// Sign-up, candidacy, answer and leave (P04 and P05: V4, C2, C3, C4, G2), parity flag on.
// This admin is used in no other test: 5 logins per account in 15 minutes.
const AURA_ADMIN = 'admin.auvergne-rhone-alpes@example.org'
test.slow()

test('a visitor signs up from a network, applies, is accepted, then leaves', async ({
  page,
  browser,
}) => {
  const { items } = (await (await page.request.get('/api/network/page/1?region=84')).json()) as {
    items: { id: number; name: string }[]
  }
  const { id, name } = items[0]!
  // A new address at each run: a retry must not meet EMAIL_TAKEN.
  const email = `lea.e2e.${Date.now()}@example.org`

  await page.goto(`/network/${id}`)
  await page.getByRole('link', { name: 'Se connecter' }).click()
  await page.getByRole('link', { name: 'Créer un compte' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Inscription')
  await page.getByLabel(/^Prénom/).fill('lÉa')
  await page.getByLabel(/^Nom/).fill('TEST')
  await page.getByLabel(/^Adresse e-mail/).fill(email)
  await page.getByLabel(/^Téléphone/).fill('abc')
  await page.getByLabel(/^Mot de passe \(/).fill('un-mot-de-passe-e2e')
  await page.getByLabel(/^Mot de passe, une deuxième fois/).fill('un-mot-de-passe-e2e')
  await page.getByRole('button', { name: 'Créer mon compte' }).click()
  await expect(page.getByRole('alert')).toHaveText('Téléphone : format invalide.')
  await expectAccessible(page)
  await page.getByLabel(/^Téléphone/).fill('06 12 34 56 78')
  await page.getByRole('button', { name: 'Créer mon compte' }).click()

  // Logged in at once, back on the network.
  await expect(page).toHaveURL(`/network/${id}`)
  await expect(page.getByRole('button', { name: 'Déconnexion' })).toBeVisible()
  await page.getByRole('button', { name: 'Rejoindre le réseau' }).click()
  await page.getByRole('button', { name: 'Annuler ma candidature' }).click()
  await expect(page.getByText('Candidature annulée.')).toBeVisible()
  await page.getByRole('button', { name: 'Rejoindre le réseau' }).click()
  await expect(page.getByText(/Votre candidature est en attente/)).toBeVisible()

  const context = await browser.newContext()
  const admin = await context.newPage()
  await login(admin, AURA_ADMIN, SEED_PASSWORD)
  await expect(admin).toHaveURL('/')
  await admin.goto('/candidatures')
  await expectAccessible(admin)
  await admin.getByRole('button', { name: `Accepter Léa Test, ${name}` }).click()
  await expect(admin.getByRole('button', { name: `Accepter Léa Test, ${name}` })).toHaveCount(0)
  await context.close()

  await page.reload()
  await expect(page.getByText('Vous êtes membre de ce réseau.')).toBeVisible()
  await page.getByRole('button', { name: 'Quitter le réseau' }).click()
  await page.getByRole('button', { name: 'Confirmer le départ' }).click()
  await expect(page.getByText('Vous avez quitté le réseau.')).toBeVisible()
})
