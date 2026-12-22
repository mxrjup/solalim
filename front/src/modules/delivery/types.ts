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

/** « 2027-01-10 » gives « 10/01/2027 ». No Date object: a calendar day has no time zone. */
export const frenchDay = (day: string) => day.split('-').reverse().join('/')
