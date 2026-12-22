import { expect, test, type Page } from '@playwright/test'
import { expectAccessible, login, openAsNationalAdmin, SEED_PASSWORD } from './helpers'

// Parity screens (P00 flag on: FEATURE_PARITE and VITE_FEATURE_PARITE are true in the e2e job).
// Two referents of the seed used nowhere else, plus the national admin (also in login.e2e.ts):
// each address has 5 login tries per 15 minutes (ADR 0006).
const GARONNE_REFERENT = 'thomas.roux@example.org' // Jardins de la Garonne
const TARN_REFERENT = 'sophie.fabre@example.org' // Coteaux du Tarn

test.slow()

async function loginAs(page: Page, email: string) {
  await login(page, email, SEED_PASSWORD)
  await expect(page).toHaveURL('/')
}

async function networkId(page: Page, name: string): Promise<number> {
  const response = await page.request.get(`/api/network/page/1?q=${encodeURIComponent(name)}`)
  const { items } = (await response.json()) as { items: { id: number; name: string }[] }
  return items.find((n) => n.name === name)!.id
}

test('the home page of a visitor lists the networks, and « Rejoindre » leads to the login with the way back', async ({
  page,
}) => {
  await page.goto('/')
  const id = await networkId(page, 'Jardins de la Garonne')
  await expect(page.getByRole('heading', { level: 2, name: 'Rejoindre un réseau' })).toBeVisible()
  await expectAccessible(page)

  await page.getByRole('link', { name: 'Rejoindre le réseau Jardins de la Garonne' }).click()
  await expect(page).toHaveURL(`/connexion?redirect=/network/${id}`)
  // The registration keeps the way back too (PageLogin).
  await expect(page.getByRole('link', { name: /créer un compte|inscri/i })).toHaveAttribute(
    'href',
    new RegExp(`redirect=.*network.*${id}`),
  )
})

test('the network search finds a network by its name, and says when nothing matches', async ({
  page,
}) => {
  await page.goto('/network')
  const search = page.getByRole('searchbox', { name: 'Rechercher un réseau' })
  const count = page.getByRole('status').filter({ hasText: /réseau/ })

  await search.fill('Garonne')
  await page.getByRole('button', { name: 'Rechercher' }).click()
  await expect(count).toHaveText('1 réseau trouvé')
  await expect(page.getByText('Jardins de la Garonne')).toBeVisible()
  await expectAccessible(page)

  await search.fill('zzzz introuvable')
  await page.getByRole('button', { name: 'Rechercher' }).click()
  await expect(count).toHaveText('0 réseau trouvé')
})

test('a referent creates, renames and deletes a sub-group of its network', async ({ page }) => {
  await loginAs(page, GARONNE_REFERENT)
  const id = await networkId(page, 'Jardins de la Garonne')
  await page.goto(`/network/${id}/sous-groupes`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sous-groupes du réseau')
  await expectAccessible(page)

  const name = `Retrait e2e ${Date.now()}`
  await page.getByLabel(/^Nom du sous-groupe/).fill(name)
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText(`Sous-groupe « ${name} » ajouté.`)

  const renamed = `${name} bis`
  await page.getByRole('button', { name: `Renommer ${name}` }).click()
  await page.getByLabel(`Nouveau nom de « ${name} »`).fill(renamed)
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByRole('status')).toHaveText(`Sous-groupe renommé en « ${renamed} ».`)

  await page.getByRole('button', { name: `Supprimer ${renamed}` }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expectAccessible(page)
  await dialog.getByRole('button', { name: 'Supprimer définitivement' }).click()
  await expect(page.getByRole('status')).toHaveText(`Sous-groupe « ${renamed} » supprimé.`)
  await expect(page.getByRole('button', { name: `Renommer ${renamed}` })).toHaveCount(0)
})

test('the national admin changes the roles of a member and reads the journal', async ({ page }) => {
  await openAsNationalAdmin(page)
  const id = await networkId(page, 'Coteaux du Tarn')
  await page.goto(`/network/${id}/membres`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Membres du réseau')
  await expectAccessible(page)

  // Producer on, then off again: the seed stays as it was for a second run.
  const roles = page.getByRole('group', { name: 'Rôles de Sophie Fabre' })
  const save = page.getByRole('button', { name: 'Enregistrer les rôles de Sophie Fabre' })
  await roles.getByLabel('Producteur').check()
  await save.click()
  try {
    await expect(page.getByRole('status')).toHaveText('Rôles de Sophie Fabre enregistrés.')
    await page.reload()
    await expect(roles.getByLabel('Producteur')).toBeChecked()
  } finally {
    // Even after a failure: the retry and the next run start from the seed.
    await roles.getByLabel('Producteur').uncheck()
    await save.click()
    await expect(page.getByRole('status')).toHaveText(
      /Rôles de Sophie Fabre enregistrés|Aucun changement/,
    )
  }

  await page.goto('/journal')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Journal des actions')
  await expect(page.getByRole('status')).toHaveText(/^\d+ actions?$/)
  await expect(page.getByText(/Auteur : Camille Durand/).first()).toBeVisible()
  await expectAccessible(page)
})

test('a referent cannot read the journal', async ({ page }) => {
  await loginAs(page, TARN_REFERENT)
  await page.goto('/journal')
  await expect(page).toHaveURL('/interdit')
  expect((await page.request.get('/api/journal')).status()).toBe(403)
})
