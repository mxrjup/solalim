import type { AuthMeDto } from '@/modules/auth/types/AuthMeDto'
import { frenchDecimal, type ProductDto } from './types'

/** Same shape as MyPurchaseDto in back/src/delivery/dto/purchase.dto.ts. */
export interface MyPurchaseDto {
  productId: number
  /** « 2.500 ». */
  quantity: string
  /** The quantity asked was reduced to what the quota allows. */
  adjusted: boolean
}

/** One line of a write: « 0 » removes the purchase. */
export interface PurchaseItem {
  productId: number
  quantity: string
}

/** Same shape as PurchaseGridDto of the back: only the cells with a purchase are listed. */
export interface PurchaseGridDto {
  users: { id: number; firstName: string; lastName: string; subgroupId: number | null }[]
  products: ProductDto[]
  quantities: { userId: number; productId: number; quantity: string }[]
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

export const totalCents = (delivery: { products: ProductDto[] }, purchases: MyPurchaseDto[]) =>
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

export const savedQuantity = (purchases: MyPurchaseDto[], productId: number) =>
  purchases.find((p) => p.productId === productId)?.quantity ?? '0'

/** When the delivery cannot be read again after a write: what is left moves by what this buyer changed. */
export const withNewPurchases = (
  products: ProductDto[],
  before: MyPurchaseDto[],
  after: MyPurchaseDto[],
): ProductDto[] =>
  products.map((p) => {
    if (p.remaining === null) return p
    const left =
      toThousandths(p.remaining)! +
      toThousandths(savedQuantity(before, p.id))! -
      toThousandths(savedQuantity(after, p.id))!
    return { ...p, remaining: (Math.max(left, 0) / 1000).toFixed(3) }
  })

/** What the answer of a write says, with the quantities cut by a quota (C7). */
export function savedMessage(products: ProductDto[], saved: MyPurchaseDto[]): string {
  const reduced = saved
    .filter((p) => p.adjusted)
    .map(
      (p) => `${products.find((x) => x.id === p.productId)?.name} (${frenchDecimal(p.quantity)})`,
    )
  if (reduced.length)
    return `Achats enregistrés, mais il ne reste pas assez de : ${reduced.join(', ')}. La quantité gardée est entre parenthèses.`
  return saved.length ? 'Achats enregistrés.' : 'Achats annulés.'
}
