export type DeliveryState = 'PREPARATION' | 'OPEN' | 'ADMINS' | 'FROZEN' | 'TERMINATED'

/** Same shape as DeliveryDto in back/src/delivery/dto/delivery.dto.ts. Dates: AAAA-MM-JJ. */
export interface DeliveryDto {
  id: number
  networkId: number
  name: string
  state: DeliveryState
  producer: { id: number; firstName: string; lastName: string } | null
  description: string
  freezeDate: string | null
  distributionDate: string | null
  purchaseCount: number
}

/** GET /delivery/:id: the products come in their display order. */
export interface DeliveryDetailDto extends DeliveryDto {
  products: ProductDto[]
}

/** Same shape as ProductDto in back/src/delivery/dto/product.dto.ts. Quantities are text: « 0.500 ». */
export interface ProductDto {
  id: number
  name: string
  priceCents: number
  unit: string
  packageQuantity: string | null
  /** null: no limit. */
  quota: string | null
  /** The part of a unit a buyer can order: « 0.500 » lets them order half a unit. */
  quantum: string
  /** In kg. */
  unitWeight: string | null
  /** Rich text, cleaned by the back. */
  description: string
  imageUrl: string | null
  position: number
  remaining: string | null
}

/**
 * Body of POST /delivery/:id/product and PUT /product/:id. Decimals: « 0,5 » or « 0.5 ». On a change, a
 * missing field keeps its value.
 */
export interface ProductRequestDto {
  name?: string
  priceCents?: number
  unit?: string
  packageQuantity?: string | null
  quota?: string | null
  quantum?: string
  /** Left out: read by the back in the unit, « 0,5 kg ». */
  unitWeight?: string | null
  description?: string
}

/** Body of PUT /delivery/:id: a missing field keeps its value, `null` clears it. */
export interface DeliveryRequestDto {
  name?: string
  producerId?: number | null
  freezeDate?: string | null
  distributionDate?: string | null
  description?: string
}

export interface DeliveryPageDto {
  items: DeliveryDto[]
  total: number
  pageSize: number
}

export const STATE_LABELS: Record<DeliveryState, string> = {
  PREPARATION: 'En préparation',
  OPEN: 'Ouverte',
  ADMINS: 'Admins seulement',
  FROZEN: 'Gelée',
  TERMINATED: 'Terminée',
}

/** Every state but the archives. */
export const ACTIVE_STATES: DeliveryState[] = ['PREPARATION', 'OPEN', 'ADMINS', 'FROZEN']

/** The delivery can still be changed (ADR 0008, section 2). */
export const isEditable = (state: DeliveryState) => state !== 'FROZEN' && state !== 'TERMINATED'

/** The producer goes forward one step at a time (P4); a manager goes to any state. */
export const PRODUCER_NEXT: Partial<Record<DeliveryState, DeliveryState>> = {
  PREPARATION: 'OPEN',
  OPEN: 'FROZEN',
  FROZEN: 'TERMINATED',
}

/** « 2027-01-10 » gives « 10/01/2027 ». No Date object: a calendar day has no time zone. */
export const frenchDay = (day: string) => day.split('-').reverse().join('/')

/** « 2.500 » gives « 2,5 ». */
export const frenchDecimal = (value: string) => String(Number(value)).replace('.', ',')

/** 250 gives « 2,50 », as typed in the price field. */
export const priceText = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')

/** « 2,5 » gives 250; null when the text is not a price. No product with a float: 1.15 * 100 is not 115. */
export function toCents(text: string): number | null {
  const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(text.trim())
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : null
}
