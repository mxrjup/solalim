import type { RouteLocationNormalizedLoaded } from 'vue-router'

/** Page asked before the login or the sign-up, only if it is a page of this site. */
export function nextPage(route: RouteLocationNormalizedLoaded): string {
  const redirect = route.query.redirect
  // "//x" and "/\\x" would leave the site.
  return typeof redirect === 'string' && /^\/(?![/\\])/.test(redirect) ? redirect : '/'
}
