import axios from 'axios'

const api = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL })

/** French message by HTTP status. The API answers in English: its text is never shown as is. */
const STATUS_MESSAGES: Record<number, string> = {
  401: 'Vous devez vous connecter.',
  403: "Vous n'avez pas le droit de faire cette action.",
  404: 'Élément introuvable.',
  409: 'Cet élément existe déjà.',
  413: "L'image est trop lourde : 5 Mo au plus.",
  429: "Trop d'essais. Attendez un peu, puis réessayez.",
  502: 'Le service est indisponible. Réessayez dans quelques minutes.',
  503: 'Le service est indisponible. Réessayez dans quelques minutes.',
  504: 'Le service est indisponible. Réessayez dans quelques minutes.',
}

const FIELDS: Record<string, string> = {
  name: 'Nom',
  description: 'Description',
  location: 'Lieu',
  shortDescription: 'Description courte',
  communeCode: 'Commune',
  file: 'Image',
  email: 'Adresse e-mail',
  password: 'Mot de passe',
  currentPassword: 'Mot de passe actuel',
  newPassword: 'Nouveau mot de passe',
  firstName: 'Prénom',
  lastName: 'Nom',
  phone: 'Téléphone',
  globalRole: 'Rôle global',
  regionIds: 'Régions',
  referentNetworkIds: 'Réseaux du référent',
  producerId: 'Producteur',
  freezeDate: 'Date de gel',
  distributionDate: 'Date de distribution',
  title: 'Titre',
  subject: 'Objet',
  body: 'Texte',
  priceCents: 'Prix',
  unit: 'Unité',
  packageQuantity: 'Quantité par carton',
  quota: 'Quota',
  quantum: 'Fraction commandable',
  unitWeight: 'Poids',
  text: 'Texte',
  plusCode: 'Position',
}

// One rule per class-validator or Nest message of the API. "f" is the field label.
// Order = priority: for a field with several messages, only the first rule's message is shown.
const RULES: [RegExp, (f: string, n: string) => string][] = [
  [/^(\w+) should not be empty$/, (f) => `${f} : champ obligatoire.`],
  [
    /^(\w+) must be shorter than or equal to (\d+) characters$/,
    (f, n) => `${f} : ${n} caractères au plus.`,
  ],
  [
    /^(\w+) must be longer than or equal to (\d+) characters$/,
    (f, n) => `${f} : ${n} caractères au moins.`,
  ],
  [/^(\w+) must be a string$/, (f) => `${f} : texte attendu.`],
  [/^(\w+) must be an email$/, (f) => `${f} : format invalide.`],
  [/^(email) must not contain spaces$/, (f) => `${f} : format invalide.`],
  [/^(phone) must be a phone number$/, (f) => `${f} : format invalide.`],
  // Hand-written rules of the API (ADR 0005, « Textes exacts des erreurs 400 »).
  [/^(currentPassword) is incorrect$/, (f) => `${f} : incorrect.`],
  [
    /^(password|newPassword) must be different from the email$/,
    (f) => `${f} : il doit être différent de l'adresse e-mail.`,
  ],
  [
    /^(newPassword) must be different from the current password$/,
    (f) => `${f} : il doit être différent du mot de passe actuel.`,
  ],
  [/^property (\w+) should not exist$/, (f) => `${f} : champ non prévu.`],
  [
    /^The image must be a JPEG, PNG or WebP file$/,
    () => "L'image doit être un fichier JPEG, PNG ou WebP.",
  ],
  [/^File is required$/, () => 'Image : champ obligatoire.'],
  [
    /^(regionIds) should not be empty for a regional admin$/,
    (f) => `${f} : choisissez au moins une région pour un admin régional.`,
  ],
  [
    /^(regionIds) must be empty unless the role is regional admin$/,
    (f) => `${f} : seul un admin régional a des régions.`,
  ],
  [/^(regionIds) must only contain existing regions$/, (f) => `${f} : région inconnue.`],
  // Orders (ADR 0008).
  [
    /^(producerId) must be a producer of this network$/,
    (f) => `${f} : cette personne n'est plus producteur du réseau.`,
  ],
  [
    /^(packageQuantity|quota|quantum|unitWeight) must be a decimal number/,
    (f) => `${f} : nombre attendu, avec 7 chiffres au plus avant la virgule et 3 après.`,
  ],
  [/^(quantum) must be above 0$/, (f) => `${f} : nombre plus grand que 0 attendu.`],
  [/^(priceCents) must /, (f) => `${f} : montant invalide.`],
  [/^a delivery has (\d+) products at most$/, () => 'Cette commande a déjà 500 produits.'],
  [
    /^(plusCode) must be a full Plus Code/,
    (f) => `${f} : code Plus complet attendu, avec 8 ou 10 caractères (exemple : 8FW4V75V+8Q).`,
  ],
  [
    /^No chosen buyer has an active account$/,
    () => 'Les comptes des acheteurs choisis sont désactivés. Choisissez une autre personne.',
  ],
  [
    /^userIds must be 1 to \d+ buyers/,
    () => 'La liste des acheteurs a changé. Copiez votre texte, puis rechargez la page.',
  ],
  // Messages (ADR 0008): an emoji can count for more than one character in the database.
  [
    /^title or text is too long once stored$/,
    () => 'Le titre ou le texte est trop long. Un émoji compte pour plusieurs caractères.',
  ],
  [/^(freezeDate|distributionDate) must /, (f) => `${f} : date invalide.`],
  [/^(referentNetworkIds) must only contain existing networks$/, (f) => `${f} : réseau inconnu.`],
]

type FieldMessage = { field: string; rank: number; text: string }

function fieldMessage(message: string): FieldMessage | undefined {
  for (const [rank, [pattern, text]] of RULES.entries()) {
    const m = pattern.exec(message)
    if (!m) continue
    const field = m[1] ?? 'file'
    const label = Object.prototype.hasOwnProperty.call(FIELDS, field) ? FIELDS[field]! : field
    return { field, rank, text: text(label, m[2] ?? '') }
  }
}

/** One message per field, the one of the highest-priority rule; fields keep the API order. */
function oneMessagePerField(messages: FieldMessage[]): string {
  const best = new Map<string, FieldMessage>()
  for (const m of messages) {
    const kept = best.get(m.field)
    if (!kept || m.rank < kept.rank) best.set(m.field, m)
  }
  return [...best.values()].map((m) => m.text).join(' ')
}

/**
 * Message for the user, always in French: one sentence per invalid field for a 400,
 * else the message of the status (`overrides` first, by the API `code` then by status),
 * else the fallback.
 */
export function apiErrorMessage(
  error: unknown,
  fallback: string,
  overrides: Record<number | string, string> = {},
): string {
  if (!axios.isAxiosError<{ message?: string | string[]; code?: string }>(error)) return fallback
  if (!error.response) return 'Le serveur ne répond pas. Vérifiez votre connexion, puis réessayez.'
  const { status, data } = error.response
  // Any write of a support session (ADR 0005, section 9), before the messages of the page.
  if (data?.code === 'IMPERSONATION_READ_ONLY')
    return 'Session de support : vous pouvez lire, mais pas modifier.'
  if (data?.code && Object.prototype.hasOwnProperty.call(overrides, data.code))
    return overrides[data.code]!
  if (overrides[status]) return overrides[status]
  if (status === 400) {
    const messages = [data?.message ?? []].flat().map(fieldMessage)
    if (messages.length && messages.every(Boolean))
      return oneMessagePerField(messages as FieldMessage[])
    return 'Certaines données sont invalides. Vérifiez le formulaire.'
  }
  return STATUS_MESSAGES[status] ?? fallback
}

const hasStatus = (error: unknown, status: number) =>
  axios.isAxiosError(error) && error.response?.status === status

/** The `code` the API gives to some errors. */
export const apiErrorCode = (error: unknown) =>
  axios.isAxiosError<{ code?: string }>(error) ? error.response?.data?.code : undefined

export const isNotFound = (error: unknown) => hasStatus(error, 404)
export const isForbidden = (error: unknown) => hasStatus(error, 403)

export default api
