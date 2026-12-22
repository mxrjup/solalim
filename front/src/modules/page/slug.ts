/** « Lancez votre réseau ! » gives « lancez-votre-reseau »: the form the API accepts (80 characters at most). */
export const slugOf = (title: string) =>
  title
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 80)
    .replace(/^-|-$/g, '')
