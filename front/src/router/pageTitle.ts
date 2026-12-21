/** Browser tab and screen readers: the page first, then the site (RGAA 8.6). */
export function setPageTitle(title?: string) {
  document.title = title ? `${title}, Solalim` : 'Solalim'
}
