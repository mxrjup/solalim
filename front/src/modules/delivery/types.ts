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
