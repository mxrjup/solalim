import { defineConfig } from '@playwright/test'
import base from './playwright.config'

// npm run e2e:mock: only the *.mock.e2e.ts tests, against a fake API (page.route).
// No back, no database: the built front is served by "vite preview". About 1 minute.
const PORT = 4174

export default defineConfig({
  ...base,
  testMatch: '**/*.mock.e2e.ts',
  use: { ...base.use, baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    env: { VITE_API_BASE_URL: '/api' },
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
