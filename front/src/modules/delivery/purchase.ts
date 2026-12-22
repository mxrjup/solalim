import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'
import type { DeliveryDetailDto, ProductDto } from './types'

/** Same shape as MyPurchaseDto in back/src/delivery/dto/purchase.dto.ts. */
export interface MyPurchaseDto {
  productId: number
  /** « 2.500 ». */
  quantity: string
  /** The quantity asked was reduced to what the quota allows. */
  adjusted: boolean
}

/** Thousandths, as whole numbers: 0.3 / 0.1 is not 3 with floats. Null when the text is not a quantity. */
export function toThousandths(text: string): number | null {
  const match = /^(\d{1,7})(?:[.,](\d{1,3}))?$/.exec(text.trim())
  return match ? Number(match[1]) * 1000 + Number((match[2] ?? '').padEnd(3, '0')) : null
}

/** What the caller can have of a product: what is left and what they already have. Null: no limit. */
export function available(product: ProductDto, mine: string): number | null {
  if (product.remaining === null) return null
  const room = toThousandths(product.remaining)! + toThousandths(mine)!
  const quantum = toThousandths(product.quantum)!
  return room - (room % quantum)
}

export const lineCents = (product: ProductDto, thousandths: number) =>
  Math.round((product.priceCents * thousandths) / 1000)

export const totalCents = (delivery: DeliveryDetailDto, purchases: MyPurchaseDto[]) =>
  purchases.reduce((sum, { productId, quantity }) => {
    const product = delivery.products.find((p) => p.id === productId)
    return product ? sum + lineCents(product, toThousandths(quantity)!) : sum
  }, 0)

/** « dernier jour », « encore 3 jours »; empty once the day is past. The day of the freeze is included. */
export function countdown(freezeDate: string, now = new Date()): string {
  // sv-SE writes AAAA-MM-JJ. Both days are read as UTC midnight: the change of hour does not count.
  const today = now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })
  const days = (Date.parse(freezeDate) - Date.parse(today)) / 86_400_000
  if (days < 0) return ''
  return days === 0 ? 'dernier jour' : `encore ${days} jour${days > 1 ? 's' : ''}`
}

/** Only a current buyer orders, whatever else they are (ADR 0008, section 4). */
export const buysIn = (user: AuthMeDto | null, networkId: number) =>
  !!user?.memberships.some((m) => m.networkId === networkId && m.roles.includes('BUYER'))
