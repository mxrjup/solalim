import { expect, test, type Page } from '@playwright/test'
import { expectAccessible, login, SEED_PASSWORD } from './helpers'

// T33b on the whole stack: a regional admin creates an account and a network, edits and deletes
// the network; a referent is refused. axe-core on each page of the journey.
// Accounts used nowhere else: each has 5 login tries per 15 minutes (ADR 0006).
const REGIONAL_ADMIN = 'admin.auvergne-rhone-alpes@example.org'
// Referent of "Velay vert" (commune 43157, Haute-Loire, Auvergne-Rhône-Alpes) in the seed.
const REFERENT = 'laure.chapuis@example.org'
// A 1 x 1 PNG: the back checks the file signature (minio/image-type.ts).
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)

test.slow()

async function loginAs(page: Page, email: string) {
  await login(page, email, SEED_PASSWORD)
  await expect(page).toHaveURL('/')
}

test('a regional admin creates a referent account', async ({ page }) => {
  await loginAs(page, REGIONAL_ADMIN)
  await page.goto('/comptes/nouveau')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Créer un compte')
  await expectAccessible(page)

  const email = `e2e-referent-${Date.now()}@example.org`
  await page.getByLabel('Prénom').fill('Inès')
  await page.getByLabel(/^Nom/).fill('Essai')
  await page.getByLabel('Adresse e-mail').fill(email)
  await page.getByLabel(/^Réseaux dont le compte est référent/).fill('Velay')
  await page.getByRole('button', { name: /^Ajouter Velay vert/ }).click()
  const created = page.waitForResponse(
    (r) => r.url().endsWith('/api/user') && r.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Créer le compte' }).click()
  expect((await created).status()).toBe(201)

  await expect(
    page.getByRole('heading', { level: 2, name: 'Compte créé pour Inès Essai' }),
  ).toBeVisible()
  await expect(page.getByText(/Mot de passe temporaire, valable/)).toBeVisible()
  await expectAccessible(page)

  // The list shows page 1 only (oldest first): the new account is checked through the API.
  const { user } = (await (await created).json()) as { user: { id: number } }
  const read = await page.request.get(`/api/user/${user.id}`)
  expect(((await read.json()) as { email: string }).email).toBe(email)

  await page.goto('/comptes')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expectAccessible(page)
})

test('a regional admin creates, edits and deletes a network', async ({ page, baseURL }) => {
  await loginAs(page, REGIONAL_ADMIN)
  await page.goto('/network/create')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ajouter un réseau')
  await expectAccessible(page)

  const name = `Réseau e2e ${Date.now()}`
  await page.getByLabel(/^Nom/).fill(name)
  await page
    .getByLabel(/^Image/)
    .setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG })
  await page.getByLabel(/^Commune \(nom ou code INSEE\)/).fill('43157')
  await page.getByRole('button', { name: /43157/ }).click()
  await page.getByLabel(/^Description courte/).fill('Créé par le test de bout en bout.')
  const created = page.waitForResponse(
    (r) => r.url().endsWith('/api/network') && r.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  const response = await created
  expect(response.status()).toBe(201)
  const { id } = (await response.json()) as { id: number }
  await expect(page).toHaveURL('/network')

  await page.goto(`/network/${id}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
  await expectAccessible(page)

  await page.getByRole('link', { name: 'Modifier' }).click()
  await expect(page).toHaveURL(`/network/${id}/edit`)
  await expectAccessible(page)
  await page.getByLabel(/^Description courte/).fill('Modifié par le test de bout en bout.')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page).toHaveURL('/network')
  await page.goto(`/network/${id}`)
  await expect(page.getByText('Modifié par le test de bout en bout.')).toBeVisible()

  await page.getByRole('button', { name: 'Supprimer', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: `Supprimer le réseau « ${name} » ?` })
  await expect(dialog).toBeVisible()
  await expectAccessible(page)
  await dialog.getByRole('button', { name: 'Supprimer définitivement' }).click()
  await expect(page).toHaveURL('/network')
  const gone = await page.request.get(`/api/network/${id}`, {
    headers: { Origin: new URL(baseURL!).origin },
  })
  expect(gone.status()).toBe(404)
})

test('a referent cannot manage accounts nor create a network', async ({ page, baseURL }) => {
  await loginAs(page, REFERENT)
  for (const path of ['/comptes', '/comptes/nouveau', '/network/create']) {
    await page.goto(path)
    await expect(page).toHaveURL('/interdit')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Accès refusé')
  }
  await expectAccessible(page)

  // The back refuses too, whatever the screen shows.
  const origin = new URL(baseURL!).origin
  expect(
    (await page.request.get('/api/user/page/1', { headers: { Origin: origin } })).status(),
  ).toBe(403)
  const write = await page.request.post('/api/network', {
    headers: { Origin: origin },
    // A valid body, so that the refusal comes from the rights and not from the validation.
    multipart: {
      name: 'Interdit',
      communeCode: '43157',
      file: { name: 'logo.png', mimeType: 'image/png', buffer: PNG },
    },
  })
  expect(write.status()).toBe(403)
})
