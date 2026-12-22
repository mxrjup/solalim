/** G11: the totals of one delivery, by product and by buyer. Quantities and weights are text with 3 digits. */
export interface PurchaseSummaryDto {
  /** All the products of the delivery, in display order, with « 0.000 » when nobody ordered them. */
  products: {
    productId: number;
    name: string;
    unit: string;
    priceCents: number;
    quantity: string;
    /** Cartons to order, rounded up; `null` when the product has no quantity per carton. */
    packages: number | null;
    /** `null` when the product has no unit weight. */
    weightKg: string | null;
    amountCents: number;
  }[];
  /** All the buyers of the grid the caller may read, in the order of the grid, with 0 when they ordered nothing. */
  buyers: {
    userId: number;
    firstName: string;
    lastName: string;
    subgroupId: number | null;
    /** Products with no unit weight count for 0. */
    weightKg: string;
    amountCents: number;
    lines: { productId: number; quantity: string; amountCents: number }[];
  }[];
  totals: { weightKg: string; amountCents: number };
}
