import { expect, test } from '@playwright/test'
import { expectAccessible, login, openAsNationalAdmin, SEED_PASSWORD } from './helpers'

// Orders of a buyer and of the members (P16, P17: C5, C6, C8, G9), parity flag on. This referent is used in no other test.
const REFERENT = 'lucas.blanc@example.org'
test.slow()

test('a buyer orders, is limited by the quota, cancels, then reads a frozen order', async ({
  page,
  browser,
}) => {
  await login(page, REFERENT, SEED_PASSWORD)
  await expect(page).toHaveURL('/')
  const headers = { Origin: new URL(page.url()).origin }
  const me = (await (await page.request.get('/api/auth/me')).json()) as {
    id: number
    memberships: { networkId: number }[]
  }
  const networkId = me.memberships[0]!.networkId
  const call = async (method: 'post' | 'put', path: string, data: object) => {
    const response = await page.request[method](`/api${path}`, { headers, data })
    expect(response.ok(), `${path} : ${response.status()}`).toBe(true)
    return (await response.json()) as { id: number }
  }
  // The seed has no buyer: the referent becomes one too. Nobody gives themselves this role.
  const context = await browser.newContext()
  const admin = await context.newPage()
  await openAsNationalAdmin(admin)
  const answer = await admin.request.put(`/api/network/${networkId}/member/${me.id}`, {
    headers,
    data: { isBuyer: true },
  })
  expect(answer.ok()).toBe(true)
  await context.close()
  const name = `Achats ${Date.now()}`
  const { id } = await call('post', `/network/${networkId}/delivery`, { name })
  await call('post', `/delivery/${id}/product`, {
    name: 'Pommes',
    priceCents: 250,
    unit: 'kg',
    quota: '3',
    quantum: '0,5',
  })
  await call('post', `/delivery/${id}/product`, { name: 'Miel', priceCents: 700, unit: 'pot' })
  await call('post', `/delivery/${id}/state`, { state: 'OPEN' })

  await page.goto('/')
  await page.getByRole('link', { name: 'Mes commandes' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mes commandes')
  await expect(page.getByRole('heading', { name })).toBeVisible()
  await expectAccessible(page)
  await page.getByRole('link', { name: `Commander : ${name}` }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)

  const apples = page.getByLabel('Quantité de Pommes')
  const honey = page.getByLabel('Quantité de Miel')
  const save = page.getByRole('button', { name: 'Enregistrer mes achats' })
  const status = page.getByRole('status')
  await apples.fill('0,3')
  await save.click()
  await expect(page.getByText('Ce produit se commande par 0,5.')).toBeVisible()
  await expect(apples).toBeFocused()
  await expectAccessible(page)

  await apples.fill('5')
  await honey.fill('1')
  await save.click()
  await expect(status).toContainText('il ne reste pas assez de : Pommes (3)')
  await expect(apples).toHaveValue('3')
  await expect(page.getByText('Total : 14,50 €')).toBeVisible()

  await honey.fill('')
  await save.click()
  await expect(status).toHaveText('Achats enregistrés.')
  await page.getByRole('link', { name: 'Retour à mes commandes' }).click()
  await expect(page.getByText('Vos achats : 1 produit, 7,50 €')).toBeVisible()

  // G9: the same person, as a referent, changes the purchases of a member.
  await page.getByRole('link', { name: `Achats des membres : ${name}` }).click()
  const row = page.getByRole('row', { name: /^Lucas Blanc/ })
  await expect(row).toContainText('7,50 €')
  await row.getByRole('button', { name: 'Modifier les achats de Lucas Blanc' }).click()
  await expect(page.getByRole('heading', { name: 'Achats de Lucas Blanc' })).toBeFocused()
  await expectAccessible(page)
  await honey.fill('2')
  await apples.fill('')
  // Typed and not saved: the page asks first. Escape keeps what is typed and gives the focus back.
  const close = page.getByRole('button', { name: 'Fermer' })
  await close.click()
  const leave = page.getByRole('dialog', { name: 'Abandonner les changements ?' })
  await expect(leave).toBeVisible()
  await expectAccessible(page)
  await page.keyboard.press('Escape')
  await expect(leave).toBeHidden()
  await expect(close).toBeFocused()
  await expect(honey).toHaveValue('2')
  // The same question for a link of the page and for « back » (#438).
  const url = page.url()
  const summary = page.getByRole('link', { name: 'Voir le récapitulatif' })
  await summary.click()
  await expect(leave).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(leave).toBeHidden()
  await expect(summary).toBeFocused()
  await page.evaluate(() => history.back())
  await expect(leave).toBeVisible()
  await leave.getByRole('button', { name: 'Continuer la saisie' }).click()
  await expect(leave).toBeHidden()
  await expect(page).toHaveURL(url)
  await expect(honey).toHaveValue('2')
  await page.getByRole('button', { name: 'Enregistrer ses achats' }).click()
  await expect(status).toHaveText('Lucas Blanc : Achats enregistrés.')
  await expect(row).toContainText('14,00 €')

  // G11: the totals by product and by buyer.
  await page.getByRole('link', { name: 'Voir le récapitulatif' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Récapitulatif de la commande')
  await expect(status).toHaveText('Total : 14,00 €, 0 kg')
  const byProduct = page.getByRole('region', { name: 'Par produit' })
  await expect(byProduct.getByRole('row', { name: /^Miel/ })).toContainText('14,00 €')
  await expect(byProduct.getByRole('row', { name: /^Pommes/ })).toHaveCount(0)
  await expect(
    page.getByRole('region', { name: 'Par acheteur' }).getByRole('row', { name: /^Lucas Blanc/ }),
  ).toContainText('Miel : 2, soit 14,00 €')
  await page.getByLabel('Montrer aussi les produits et les acheteurs sans achat').check()
  await expect(byProduct.getByRole('row', { name: /^Pommes/ })).toBeVisible()
  await expectAccessible(page)
  for (const [name, file] of [
    ['Récapitulatif (Excel)', `commande-${id}-recapitulatif.xlsx`],
    ['Récapitulatif (PDF)', `commande-${id}-recapitulatif.pdf`],
    ['Cartes à imprimer', `commande-${id}-cartes.pdf`],
  ]) {
    const download = page.waitForEvent('download')
    await page.getByRole('link', { name }).click()
    expect((await download).suggestedFilename()).toBe(file)
    expect(await (await download).failure()).toBeNull()
  }

  await call('post', `/delivery/${id}/state`, { state: 'FROZEN' })
  // G16: an e-mail to the buyers. The tests have no mail server: the API really refuses, then its « yes » is simulated.
  await page.goto(`/commandes/${id}`)
  await page.getByRole('link', { name: 'Écrire aux acheteurs' }).click()
  await expect(page.getByRole('checkbox', { name: 'Lucas Blanc (14,00 €)' })).toBeChecked()
  await expectAccessible(page)
  const send = page.getByRole('button', { name: 'Envoyer à 1 acheteur' })
  await send.click()
  await expect(page.getByRole('alert')).toContainText("Rien n'est parti.")
  await page.route('**/invoice-mail', (route) =>
    route.fulfill({ status: 202, json: { recipients: 1 } }),
  )
  await send.click()
  await expect(status).toHaveText("E-mail en cours d'envoi à 1 acheteur.")
  await expect(status).toBeFocused()
  await expectAccessible(page)
  await page.goto(`/commandes/${id}/achats`)
  await expect(page.getByRole('row', { name: /^Miel/ })).toContainText('14,00 €')
  await expect(page.getByRole('row', { name: /^Pommes/ })).toHaveCount(0)
  await expect(save).toHaveCount(0)
  await expectAccessible(page)
})
