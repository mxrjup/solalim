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
