import { expect, test } from '@playwright/test'
import { openAsNationalAdmin } from './helpers'

// The MVP as delivered: FEATURE_PARITE and VITE_FEATURE_PARITE are false. Runs only with
// E2E_PARITY=false (see playwright.config.ts and the e2e job of ci.yml, issue #392).

test.slow()

// A sample of parity pages (router.ts, meta.parity). Without the flag they are not registered:
// the address falls back to the home page.
const PARITY_PAGES = [
  '/pages',
  '/inscription',
  '/mot-de-passe-oublie',
  '/password/reset',
  '/mon-compte',
  '/mes-commandes',
  '/mes-achats',
  '/classement',
  '/journal',
  '/candidatures',
  '/administration',
  '/messages',
  '/commandes/1',
  '/producteurs/1',
  '/network/1/membres',
  '/network/1/achats',
]

// A sample of the routes under @Parity() (back/src/**/*.controller.ts): 404, as if they did not exist.
// The guard sits on the controller class, so a sample proves the mechanism.
const PARITY_PUBLIC_GET = ['/api/page', '/api/page/accueil', '/api/producer/map', '/api/producer/1']
const PARITY_PUBLIC_POST = ['/api/auth/register', '/api/auth/password/forgot', '/api/auth/password/reset']
const PARITY_SESSION_GET = [
  '/api/journal',
  '/api/ranking',
  '/api/ranking/me',
  '/api/candidacy',
  '/api/account',
  '/api/message',
  '/api/purchase/history',
  '/api/network/1/delivery',
  '/api/network/1/member',
  '/api/network/1/directory',
  '/api/network/1/subgroup',
  '/api/network/1/crosstab',
  '/api/delivery/1',
  '/api/delivery/1/invoice-mail',
]

// A link to a parity page: the path starts with one of these.
const PARITY_LINK =
  /^\/(pages|inscription|mot-de-passe-oublie|password\/reset|mon-compte|mes-commandes|mes-achats|classement|journal|candidatures|administration|messages|commandes|producteurs|nouvelle-page)(\/|$)|^\/network\/\d+\/(sous-groupes|membres|annuaire|messages|archives|achats)/

test('a parity page address falls back to the home page', async ({ page }) => {
  for (const path of PARITY_PAGES) {
    await page.goto(path)
    await expect(page, path).toHaveURL('/')
  }
})

test('the parity routes of the API answer "not found", with and without a session', async ({
  page,
  request,
  baseURL,
}) => {
  // A write needs the Origin header (CSRF); the parity guard answers first.
  const headers = { Origin: new URL(baseURL!).origin }
  for (const path of PARITY_PUBLIC_GET)
    expect((await request.get(path)).status(), `GET ${path}`).toBe(404)
  for (const path of PARITY_PUBLIC_POST)
    expect((await request.post(path, { headers, data: {} })).status(), `POST ${path}`).toBe(404)

  await openAsNationalAdmin(page)
  for (const path of PARITY_SESSION_GET)
    expect((await page.request.get(path)).status(), `GET ${path}`).toBe(404)
  // The MVP routes stay open with the same session.
  expect((await page.request.get('/api/network/map')).status()).toBe(200)
  expect((await page.request.get('/api/user/page/1')).status()).toBe(200)
})

test('no parity link is shown, to a visitor or to the national admin', async ({
  page,
  context,
}) => {
  const parityLinks = () =>
    page.locator('a[href^="/"]').evaluateAll(
      (links, source) =>
        links
          .map((a) => a.getAttribute('href') ?? '')
          .filter((href) => new RegExp(source).test(href)),
      PARITY_LINK.source,
    )

  const { items } = (await (await page.request.get('/api/network/page/1')).json()) as {
    items: { id: number }[]
  }
  const pages = ['/', '/network', '/carte', '/connexion', '/aide', `/network/${items[0]!.id}`]
  for (const path of pages) {
    await page.goto(path)
    await expect(page.locator('h1')).toBeVisible()
    expect(await parityLinks(), `visitor on ${path}`).toEqual([])
  }

  // The session of the worker: the API allows 5 logins per account in 15 minutes (ADR 0006).
  await context.clearCookies()
  await openAsNationalAdmin(page)
  const { items: users } = (await (await page.request.get('/api/user/page/1')).json()) as {
    items: { id: number }[]
  }
  for (const path of ['/', '/network', `/network/${items[0]!.id}`, '/comptes', `/comptes/${users[0]!.id}`]) {
    await page.goto(path)
    await expect(page.locator('h1')).toBeVisible()
    expect(await parityLinks(), `national admin on ${path}`).toEqual([])
  }
})
