import { expect, test } from '@playwright/test'
import { openAsNationalAdmin } from './helpers'

// Settings of a network (P04: G3), parity flag on. These two networks are used in no other test.
const FIRST = 'Lac et montagne'
const SECOND = 'Loire fermière'
test.slow()

test('the automatic validation takes at once a buyer of another network, and a hidden network leaves the list', async ({
  page,
  browser,
}) => {
  await openAsNationalAdmin(page)
  const headers = { Origin: new URL(page.url()).origin }
  const idOf = async (name: string) => {
    const response = await page.request.get(`/api/network/page/1?q=${encodeURIComponent(name)}`)
    const { items } = (await response.json()) as { items: { id: number; name: string }[] }
    return items.find((n) => n.name === name)!.id
  }
  const [first, second] = [await idOf(FIRST), await idOf(SECOND)]

  // A new account, buyer of the first network after the answer of the admin.
  const context = await browser.newContext()
  const buyer = await context.newPage()
  const signUp = await buyer.request.post('/api/auth/register', {
    headers,
    data: {
      email: `tom.e2e.${Date.now()}@example.org`,
      firstName: 'Tom',
      lastName: 'Essai',
      password: 'un-mot-de-passe-e2e',
    },
  })
  const { id: userId } = (await signUp.json()) as { id: number }
  await buyer.request.post(`/api/network/${first}/candidacy`, { headers })
  const answer = await page.request.put(`/api/network/${first}/candidacy/${userId}`, {
    headers,
    data: { accept: true },
  })
  expect(answer.ok()).toBe(true)

  await page.goto(`/network/${second}/membres`)
  await page.getByRole('button', { name: 'Activer la validation automatique' }).click()
  try {
    await expect(page.getByRole('status')).toHaveText('Validation automatique activée.')
    await buyer.goto(`/network/${second}`)
    await buyer.getByRole('button', { name: 'Rejoindre le réseau' }).click()
    await expect(buyer.getByText('Vous avez rejoint le réseau.')).toBeVisible()
  } finally {
    // Even after a failure: the retry and the next run start from the seed.
    await page.request.put(`/api/network/${second}/validation`, {
      headers,
      data: { autoValidate: false },
    })
  }

  const setVisible = async (visible: boolean) => {
    await page.goto(`/network/${second}/edit`)
    await page.getByRole('checkbox', { name: /^Visible/ }).setChecked(visible)
    const saved = page.waitForResponse((r) => r.request().method() === 'PUT')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    expect((await saved).ok()).toBe(true)
  }
  const visitor = await browser.newContext()
  const readsIt = async () =>
    (await visitor.request.get(new URL(`/api/network/${second}`, page.url()).href)).status()
  try {
    await setVisible(false)
    expect(await readsIt()).toBe(404)
  } finally {
    await setVisible(true)
  }
  expect(await readsIt()).toBe(200)
  await visitor.close()
  await context.close()
})
