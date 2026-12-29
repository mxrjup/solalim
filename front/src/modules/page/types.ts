/** `body` is HTML cleaned by the back (ADR 0008, section 9). */
export interface PageSummaryDto {
  slug: string
  title: string
}

export interface PageDto extends PageSummaryDto {
  body: string
  updatedAt: string
}

/** Pages the site itself shows: the home text (V1) and the legal notice of the footer (V7). */
export const HOME_SLUG = 'accueil'
export const LEGAL_SLUG = 'mentions-legales'

/** Where a page is read: the home text is on the home page, except for someone signed in, who sees their networks there. */
export const linkOf = (slug: string, isSignedIn: boolean) =>
  slug === HOME_SLUG && !isSignedIn ? '/' : `/pages/${slug}`
