import api from '@/config/axios'

/** Same shape as back/src/delivery/dto/summary.dto.ts. Quantities and weights are text with 3 digits. */
export interface PurchaseSummaryDto {
  products: {
    productId: number
    name: string
    unit: string
    priceCents: number
    quantity: string
    /** Cartons to order; null when the product has no quantity per carton. */
    packages: number | null
    weightKg: string | null
    amountCents: number
  }[]
  buyers: {
    userId: number
    firstName: string
    lastName: string
    subgroupId: number | null
    weightKg: string
    amountCents: number
    lines: { productId: number; quantity: string; amountCents: number }[]
  }[]
  totals: { weightKg: string; amountCents: number }
}

export const EXPORTS = [
  ['summary.xlsx', 'Récapitulatif (Excel)'],
  ['summary.pdf', 'Récapitulatif (PDF)'],
  ['cards.pdf', 'Cartes à imprimer, une par acheteur (PDF)'],
] as const

/** Address of a file of the summary, with the choices of the screen (ADR 0008, section 12). */
export const exportUrl = (
  deliveryId: number,
  file: (typeof EXPORTS)[number][0],
  subgroupId?: number,
  empty = false,
) =>
  api.getUri({
    url: `/delivery/${deliveryId}/purchase/${file}`,
    params: { subgroupId, empty: empty || undefined },
  })
