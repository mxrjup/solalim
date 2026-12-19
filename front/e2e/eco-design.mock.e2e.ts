import { expect, test } from '@playwright/test'
import { expectAccessible, mockApi } from './helpers'

// T53 (RGESN 1.12): the eco-design statement is reachable from the footer of every page.

test('the footer opens the eco-design statement', async ({ page }) => {
  await mockApi(page)
  await page.goto('/aide')
  await page
    .getByRole('navigation', { name: 'Pied de page' })
    .getByRole('link', { name: 'Écoconception' })
    .click()
  await expect(page).toHaveURL('/eco-conception')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("Déclaration d'écoconception")
  await expectAccessible(page)
})
