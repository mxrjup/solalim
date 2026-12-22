import AxeBuilder from '@axe-core/playwright'
import { expect, type Cookie, type Page, type Route } from '@playwright/test'

/** Password of the seeded accounts: SEED_PASSWORD of the e2e job in ci.yml and of local.mjs. */
export const SEED_PASSWORD = process.env.SEED_PASSWORD ?? 'ci-seed-password-12'
/** The login password field. Its label ends with a star once the field is required (ElementForm), and the regex accepts it with or without the star, and "Mot de passe actuel" must not match. */
export const PASSWORD_FIELD = /^Mot de passe( \*)?$/
export const NATIONAL_ADMIN = 'admin.national@example.org'

/** Fails on any "serious" or "critical" axe violation (WCAG 2.1 A and AA rules, the base of the RGAA). */
export async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  const blocking = violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} (${v.impact}) : ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
  expect(blocking, `Page ${page.url()}`).toEqual([])
}

export async function login(page: Page, email: string, password: string) {
  await page.goto('/connexion')
  await page.getByLabel('Adresse e-mail').fill(email)
  await page.getByLabel(PASSWORD_FIELD).fill(password)
  await page.getByRole('button', { name: 'Se connecter' }).click()
}

let adminCookies: Cookie[] | undefined

/**
 * Opens the home page as the national admin. One login per worker, then the same session: the API
 * allows 5 logins per account in 15 minutes. A test that logs out or starts a support session uses `login`.
 */
export async function openAsNationalAdmin(page: Page) {
  if (adminCookies) {
    await page.context().addCookies(adminCookies)
    await page.goto('/')
  } else await login(page, NATIONAL_ADMIN, SEED_PASSWORD)
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('button', { name: 'Déconnexion' })).toBeVisible()
  adminCookies = await page.context().cookies()
}

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

/**
 * Fake API for fast tests (npm run e2e:mock): only the auth routes. One account, MOCK_EMAIL,
 * with MOCK_PASSWORD; `mustChangePassword` makes its password temporary. Other routes answer 404.
 */
export const MOCK_EMAIL = 'ana.martin@example.org'
export const MOCK_PASSWORD = 'mot-de-passe-12'

export async function mockApi(page: Page, { mustChangePassword = false } = {}) {
  const account = {
    id: 1,
    email: MOCK_EMAIL,
    firstName: 'Ana',
    lastName: 'Martin',
    globalRole: 'NONE',
    regions: [],
    memberships: [],
    mustChangePassword,
  }
  let session = false
  await page.route('**/api/**', (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace(/^\/api/, '')
    const unauthorized = { statusCode: 401, message: 'Unauthorized' }
    if (path === '/auth/me') return session ? json(route, account) : json(route, unauthorized, 401)
    if (path === '/auth/login') {
      const { email, password } = request.postDataJSON() as { email: string; password: string }
      session = email === MOCK_EMAIL && password === MOCK_PASSWORD
      return session ? json(route, account) : json(route, unauthorized, 401)
    }
    if (path === '/auth/logout') {
      session = false
      return route.fulfill({ status: 204 })
    }
    if (path === '/auth/password') {
      const { currentPassword } = request.postDataJSON() as { currentPassword: string }
      if (currentPassword !== MOCK_PASSWORD)
        return json(route, { statusCode: 400, message: ['currentPassword is incorrect'] }, 400)
      account.mustChangePassword = false
      return route.fulfill({ status: 204 })
    }
    return json(route, { statusCode: 404, message: 'Not Found' }, 404)
  })
}
