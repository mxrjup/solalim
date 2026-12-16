import axios from 'axios'

const api = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL })

/** French message by HTTP status. The API answers in English: its text is never shown as is. */
const STATUS_MESSAGES: Record<number, string> = {
  401: 'Vous devez vous connecter.',
  403: "Vous n'avez pas le droit de faire cette action.",
  404: 'Élément introuvable.',
  409: 'Cet élément existe déjà.',
  413: "L'image est trop lourde : 5 Mo au plus.",
  429: 'Trop d’essais. Attendez un peu, puis réessayez.',
}

const FIELDS: Record<string, string> = {
  name: 'Nom',
  description: 'Description',
  location: 'Lieu',
  file: 'Image',
}

// One rule per class-validator or Nest message of the API. "f" is the field label.
const RULES: [RegExp, (f: string, n: string) => string][] = [
  [/^(\w+) should not be empty$/, (f) => `${f} : champ obligatoire.`],
  [
    /^(\w+) must be shorter than or equal to (\d+) characters$/,
    (f, n) => `${f} : ${n} caractères au plus.`,
  ],
  [/^(\w+) must be a string$/, (f) => `${f} : texte attendu.`],
  [/^property (\w+) should not exist$/, (f) => `${f} : champ non prévu.`],
  [
    /^The image must be a JPEG, PNG or WebP file$/,
    () => "L'image doit être un fichier JPEG, PNG ou WebP.",
  ],
  [/^File is required$/, () => 'Image : champ obligatoire.'],
]

function fieldMessage(message: string): string | undefined {
  for (const [pattern, text] of RULES) {
    const m = pattern.exec(message)
    if (!m) continue
    const field = m[1] ?? ''
    return text(
      Object.prototype.hasOwnProperty.call(FIELDS, field) ? FIELDS[field]! : field,
      m[2] ?? '',
    )
  }
}

/**
 * Message for the user, always in French: one line per invalid field for a 400,
 * else the message of the status (`overrides` first), else the fallback.
 */
export function apiErrorMessage(
  error: unknown,
  fallback: string,
  overrides: Record<number, string> = {},
): string {
  if (!axios.isAxiosError<{ message?: string | string[] }>(error)) return fallback
  if (!error.response) return 'Le serveur ne répond pas. Vérifiez votre connexion, puis réessayez.'
  const { status, data } = error.response
  if (overrides[status]) return overrides[status]
  if (status === 400) {
    const messages = [data?.message ?? []].flat().map(fieldMessage)
    if (messages.length && messages.every(Boolean)) return messages.join(' ')
    return 'Certaines données sont invalides. Vérifiez le formulaire.'
  }
  return STATUS_MESSAGES[status] ?? fallback
}

export function isNotFound(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 404
}

export default api
