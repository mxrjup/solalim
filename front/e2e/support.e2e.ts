import { expect, test } from '@playwright/test'
import { expectAccessible, login, NATIONAL_ADMIN, SEED_PASSWORD } from './helpers'

// Support session (P31: A6), parity flag on.
test.slow()

test('the national admin sees the site as a referent, read only, then comes back', async ({
  page,
}) => {
  await login(page, NATIONAL_ADMIN, SEED_PASSWORD)
  await expect(page).toHaveURL('/')
  const { items } = (await (await page.request.get('/api/network/page/1?q=Velay')).json()) as {
    items: { id: number }[]
  }
  const network = items[0]!.id
  const members = (await (await page.request.get(`/api/network/${network}/member`)).json()) as {
    userId: number
    lastName: string
  }[]
  const { userId } = members.find((m) => m.lastName === 'Chapuis')!

  await page.goto(`/comptes/${userId}`)
  await page.getByRole('button', { name: 'Voir Solalim comme cette personne' }).click()
  await expect(page).toHaveURL('/')
  const banner = page.getByRole('region', { name: 'Session de support' })
  await expect(banner).toContainText('Laure Chapuis')
  await expect(page.getByRole('link', { name: 'Comptes' })).toHaveCount(0)
  await expectAccessible(page)

  // The banner stays after a reload, and a write is refused.
  await page.goto('/administration')
  await expect(banner).toBeVisible()
  await page.goto(`/network/${network}/sous-groupes`)
  await page.getByLabel(/^Nom du sous-groupe/).fill('Interdit e2e')
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Session de support')

  await banner.getByRole('button', { name: 'Revenir à mon compte' }).click()
  await expect(page).toHaveURL(`/comptes/${userId}`)
  await expect(banner).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Comptes' })).toBeVisible()
})
