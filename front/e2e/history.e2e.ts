import { expect, test } from '@playwright/test'
import { expectAccessible, login, openAsNationalAdmin, SEED_PASSWORD } from './helpers'

// History, ranking and crosstab (P21, P19: C9, C10, A8, G12), parity flag on. This referent is used in no other test.
const REFERENT = 'pierre.larrieu@example.org'
test.slow()

test('a buyer reads their history and their rank, the national admin reads the ranking', async ({
  page,
  browser,
}) => {
  await login(page, REFERENT, SEED_PASSWORD)
  await expect(page).toHaveURL('/')
  const headers = { Origin: new URL(page.url()).origin }
  const me = (await (await page.request.get('/api/auth/me')).json()) as {
    id: number
    memberships: { networkId: number; networkName: string }[]
  }
  const { networkId, networkName } = me.memberships[0]!
  const context = await browser.newContext()
  const admin = await context.newPage()
  await openAsNationalAdmin(admin)
  // The seed has no buyer: the referent becomes one too. Nobody gives themselves this role.
  const answer = await admin.request.put(`/api/network/${networkId}/member/${me.id}`, {
    headers,
    data: { isBuyer: true },
  })
  expect(answer.ok()).toBe(true)

  const call = async (method: 'post' | 'put', path: string, data: object) => {
    const response = await page.request[method](`/api${path}`, { headers, data })
    expect(response.ok(), `${path} : ${response.status()}`).toBe(true)
    return (await response.json()) as { id: number }
  }
  const name = `Historique ${Date.now()}`
  const { id } = await call('post', `/network/${networkId}/delivery`, { name })
  const product = await call('post', `/delivery/${id}/product`, {
    name: 'Pommes',
    priceCents: 333,
    unit: 'kg',
    quantum: '0,5',
  })
  await call('post', `/delivery/${id}/state`, { state: 'OPEN' })
  await call('put', `/delivery/${id}/purchase/me`, {
    items: [{ productId: product.id, quantity: '1,5' }],
  })
  await call('post', `/delivery/${id}/state`, { state: 'FROZEN' })

  await page.getByRole('link', { name: 'Mon compte' }).click()
  await expect(page.getByText(/Votre rang dans le classement des acheteurs : \d+\./)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Voir le classement' })).toHaveCount(0)
  await expectAccessible(page)
  await page.getByRole('link', { name: "Voir l'historique de mes achats" }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Historique de mes achats')
  await expect(page.getByRole('heading', { level: 2, name: networkName })).toBeVisible()
  // 1.5 × 3.33 € = 4.995 €, rounded up.
  await expect(
    page.getByRole('region', { name }).getByRole('row', { name: /^Pommes/ }),
  ).toContainText('5,00 €')
  await expectAccessible(page)

  // G12: who bought in which orders of the network, for its referent.
  await page.goto('/administration')
  await page.getByRole('link', { name: `Achats par commande de ${networkName}` }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Achats par commande')
  await expect(page.getByRole('columnheader', { name: `${name} (gelée)` })).toBeVisible()
  await expect(page.getByRole('row', { name: /^Pierre Larrieu/ })).toContainText('5,00 €')
  await expectAccessible(page)
  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Télécharger ce tableau (PDF)' }).click()
  expect((await download).suggestedFilename()).toBe(`reseau-${networkId}-tableau-croise.pdf`)
  expect(await (await download).failure()).toBeNull()

  await page.goto('/classement')
  await expect(page).toHaveURL('/interdit')

  await admin.goto('/mon-compte')
  await admin.getByRole('link', { name: 'Voir le classement' }).click()
  await expect(admin.getByRole('heading', { level: 1 })).toHaveText('Classement des acheteurs')
  await expect(admin.getByRole('row', { name: /Pierre Larrieu/ })).toBeVisible()
  await expectAccessible(admin)
  await context.close()
})
