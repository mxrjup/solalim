import { expect, test } from '@playwright/test'
import { expectAccessible, login, SEED_PASSWORD } from './helpers'

// Profile of a producer (P28: P6, G17), parity flag on. This referent is used in no other test.
const REFERENT = 'julie.perrin@example.org'
test.slow()

test('a producer writes their profile, a visitor reads it, a referent corrects it', async ({
  page,
  browser,
}) => {
  // A new account asks to join the network; the referent makes it a producer.
  await page.goto('/')
  const headers = { Origin: new URL(page.url()).origin }
  const lastName = `Verger${Date.now()}`.replace(/\d/g, (d) => 'abcdefghij'[Number(d)]!)
  const email = `${lastName}@example.org`
  const data = { firstName: 'Zoé', lastName, email, phone: '', password: 'un-mot-de-passe-e2e' }
  expect((await page.request.post('/api/auth/register', { headers, data })).ok()).toBe(true)

  const referent = await (await browser.newContext()).newPage()
  await login(referent, REFERENT, SEED_PASSWORD)
  await expect(referent).toHaveURL('/')
  const me = async (p: typeof page) =>
    (await (await p.request.get('/api/auth/me')).json()) as {
      id: number
      memberships: { networkId: number; roles: string[] }[]
    }
  const network = (await me(referent)).memberships.find((m) => m.roles.includes('REFERENT'))!
  const { id } = await me(page)
  const applied = await page.request.post(`/api/network/${network.networkId}/candidacy`, {
    headers,
  })
  expect(applied.ok()).toBe(true)
  const promoted = await referent.request.put(`/api/network/${network.networkId}/member/${id}`, {
    headers,
    data: { isProducer: true, isCandidate: false },
  })
  expect(promoted.ok()).toBe(true)

  await page.goto('/mon-compte')
  await page.getByRole('link', { name: 'Voir ma fiche de producteur' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Zoé Verger/)
  await expectAccessible(page)
  await page.getByRole('link', { name: 'Modifier la fiche' }).click()
  await page.getByRole('textbox', { name: 'Description' }).fill('Pommes et poires du verger')
  await page.getByLabel(/^Position/).fill('JV8G+2Q')
  // A wide picture made in the browser: the page cuts and reduces it before sending it.
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1600
    canvas.height = 900
    canvas.getContext('2d')!.fillRect(0, 0, 1600, 900)
    return canvas.toDataURL('image/png').split(',')[1]!
  })
  await page.getByLabel(/^Image/).setInputFiles({
    name: 'verger.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  })
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByRole('alert')).toContainText('Position : code Plus complet attendu')
  await expectAccessible(page)
  await page.getByLabel(/^Position/).fill('8FM4JV6G+2Q')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page).toHaveURL(`/producteurs/${id}`)

  // A visitor, without any session.
  const visitor = await (await browser.newContext()).newPage()
  await visitor.goto(`/producteurs/${id}`)
  await expect(visitor.getByText('Pommes et poires du verger')).toBeVisible()
  await expect(visitor.getByRole('main').locator('img')).toHaveJSProperty('naturalWidth', 600)
  await expect(visitor.getByRole('link', { name: 'Modifier la fiche' })).toHaveCount(0)
  await expectAccessible(visitor)
  await visitor.goto('/carte')
  await expect(visitor.getByRole('main').getByRole('status')).toHaveText(/ et \d+ producteurs? /)
  const list = visitor.getByRole('region', { name: 'Liste des producteurs de la carte' })
  await expect(list.locator(`a[href="/producteurs/${id}"]`)).toHaveText(/^Zoé Verger/)
  await expectAccessible(visitor)

  await referent.goto(`/network/${network.networkId}/annuaire`)
  await referent.getByRole('link', { name: /^Fiche de Zoé Verger/ }).click()
  await referent.getByRole('link', { name: 'Modifier la fiche' }).click()
  await expect(referent.getByLabel(/^Position/)).not.toHaveValue('')
  await referent.getByLabel(/^Position/).fill('')
  await referent.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(referent).toHaveURL(`/producteurs/${id}`)
  await expect(referent.getByText('Pommes et poires du verger')).toBeVisible()
})
