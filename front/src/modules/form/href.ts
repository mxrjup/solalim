const SCHEME = /^[a-z][a-z\d+.-]*:/i

/** Addresses the back keeps in a rich text (back/src/common/rich-text.ts): it drops any other one. */
export const isKeptHref = (url: string) =>
  !url.startsWith('//') && (!SCHEME.test(url) || /^(https?|mailto):/i.test(url))

/** The link for what someone typed: a site page, an e-mail address or a web address; undefined when wrong. */
export function hrefOf(typed: string): string | undefined {
  if (!isKeptHref(typed)) return undefined
  if (typed.startsWith('/')) return typed
  const href = SCHEME.test(typed)
    ? typed
    : /^[^\s@/]+@[^\s@/]+$/.test(typed)
      ? `mailto:${typed}`
      : `https://${typed}`
  return URL.canParse(href) ? href : undefined
}
