/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base of the API, e.g. /api behind nginx. Read at build time from the root .env. */
  readonly VITE_API_BASE_URL: string
  /** "true" shows the parity pages (P00). Read at build time. */
  readonly VITE_FEATURE_PARITE?: string
}
