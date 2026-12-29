import { expect, test, type Page } from '@playwright/test'
import { expectAccessible, openAsNationalAdmin } from './helpers'

// Content pages (P29: V1, V7, A9), parity flag on. The test deletes what it writes, also after a failure.
test.slow()

const SLUGS = ['page-de-test-e2e', 'accueil']

async function clean(page: Page) {
  const headers = { Origin: new URL(page.url()).origin }
  for (const slug of SLUGS) await page.request.delete(`/api/page/${slug}`, { headers })
}

test('a national admin writes a page and the home text, a visitor reads and finds them', async ({
  page,
  browser,
}) => {
  await openAsNationalAdmin(page)
  await clean(page)
  try {
    await page.getByRole('link', { name: "Pages d'information" }).click()
    await page.getByRole('link', { name: 'Créer une page' }).click()
    await page.getByLabel('Titre *').fill('Page de test e2e')
    const text = page.getByRole('textbox', { name: 'Texte' })
    const tools = page.getByRole('group', { name: 'Mise en forme : Texte' })
    await text.click()
    // The focus comes back to the text one frame after a click on a tool: wait for it before typing.
    await tools.getByRole('button', { name: 'Titre', exact: true }).click()
    await expect(text).toBeFocused()
    await page.keyboard.type('Une partie')
    await page.keyboard.press('Enter')
    await page.keyboard.type('2026. mot-introuvable-ailleurs ')
    await tools.getByRole('button', { name: 'Gras' }).click()
    await expect(text).toBeFocused()
    await expect(tools.getByRole('button', { name: 'Gras' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await page.keyboard.type('important')
    await page.keyboard.press('Enter')
    await tools.getByRole('button', { name: 'Gras' }).click()
    await expect(text).toBeFocused()
    await tools.getByRole('button', { name: 'Liste à puces' }).click()
    await expect(text).toBeFocused()
    await page.keyboard.type('Un')
    await page.keyboard.press('Enter')
    await tools.getByRole('button', { name: 'Lien' }).click()
    await page.getByLabel(/^Adresse du lien/).fill('www.civam.org')
    await page.keyboard.press('Enter')
    await expect(text.getByRole('link', { name: 'www.civam.org' })).toBeVisible()
    await expectAccessible(page)

    // No keyboard trap, also in a list (RGAA 12.9).
    await text.focus()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Enregistrer' })).toBeFocused()
    await page.keyboard.press('Enter')

    await expect(page).toHaveURL('/pages/page-de-test-e2e')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page de test e2e')

    await page.goto('/pages/accueil/modifier')
    await page.getByLabel('Titre *').fill('Accueil de test')
    await page.getByRole('textbox', { name: 'Texte' }).fill('Bienvenue sur la page de test')
    await page.getByRole('button', { name: 'Enregistrer' }).click()
    // Signed in, the home page shows the networks: the text has its own address (#440).
    await expect(page).toHaveURL('/pages/accueil')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Accueil de test')

    // A visitor, without any session.
    const visitor = await (await browser.newContext()).newPage()
    await visitor.goto('/')
    await expect(visitor.getByRole('heading', { name: 'Accueil de test' })).toBeVisible()
    await visitor.getByRole('link', { name: "Pages d'information" }).click()
    await visitor.getByLabel('Rechercher dans les pages').fill('mot-introuvable')
    await visitor.getByRole('button', { name: 'Rechercher' }).click()
    await expect(visitor.getByRole('status')).toHaveText('1 page')
    await expectAccessible(visitor)
    await visitor.getByRole('link', { name: 'Page de test e2e' }).click()
    await expect(visitor.getByRole('heading', { level: 2, name: 'Une partie' })).toBeVisible()
    await expect(visitor.locator('strong', { hasText: 'important' })).toBeVisible()
    await expect(visitor.getByRole('link', { name: 'www.civam.org' })).toHaveAttribute(
      'href',
      /^https:\/\/www\.civam\.org/,
    )
    await expect(visitor.getByRole('link', { name: 'Modifier cette page' })).toHaveCount(0)
    await expectAccessible(visitor)
    // Typed text stays text: no list that would lose its number.
    await expect(visitor.getByText('2026. mot-introuvable-ailleurs')).toBeVisible()
    await visitor.context().close()

    await page.goto('/pages/page-de-test-e2e/modifier')
    await page.getByRole('button', { name: 'Supprimer la page' }).click()
    await page.getByRole('button', { name: 'Supprimer définitivement' }).click()
    await expect(page).toHaveURL('/pages')
    await expect(page.getByRole('link', { name: 'Page de test e2e' })).toHaveCount(0)
  } finally {
    await clean(page)
  }
})
