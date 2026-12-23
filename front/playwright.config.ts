import { defineConfig } from '@playwright/test'

// The whole stack (nginx, back, database, storage) must run: see "e2e" in .github/workflows/ci.yml.
// Files end in .e2e.ts so Vitest does not pick them up.
// E2E_PARITY=false: the stack is built with the parity flag off (the MVP as delivered, issue #392).
// Then only the MVP tests run, plus parity-off.e2e.ts, which proves the parity screens and routes are hidden.
const parityOff = process.env.E2E_PARITY === 'false'
const MVP_TESTS = ['smoke', 'login', 'accounts-networks', 'network-map', 'accessibility', 'page-weight']
export default defineConfig({
  testDir: 'e2e',
  testMatch: parityOff
    ? [...MVP_TESTS.map((name) => `**/${name}.e2e.ts`), '**/parity-off.e2e.ts']
    : '**/*.e2e.ts',
  testIgnore: parityOff ? [] : '**/parity-off.e2e.ts',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:8080',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
})
