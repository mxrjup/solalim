import type { PurchaseGridDto } from './dto/purchase.dto';
import type { PurchaseSummaryDto } from './dto/summary.dto';

/** « 2.5 » or « 2.500 » → 2500n (thousandths: no floating point). */
const milli = (text: string): bigint => {
  const [whole, decimals = ''] = text.split('.');
  return BigInt(whole + decimals.padEnd(3, '0').slice(0, 3));
};

/** 2500n → « 2.500 ». */
const text = (value: bigint): string =>
  `${value / 1000n}.${(value % 1000n).toString().padStart(3, '0')}`;

/** The price of a line, in cents, rounded half up (the same rule as the history, ADR 0008, section 7). */
const lineCents = (priceCents: number, quantity: bigint): number =>
  Number((BigInt(priceCents) * quantity + 500n) / 1000n);

/** Quantity × weight of one unit, in thousandths of kg, rounded half up. */
const weight = (quantity: bigint, unitWeight: bigint): bigint =>
  (quantity * unitWeight + 500n) / 1000n;

/**
 * G11: totals by product and by buyer, from the grid the caller may read (ADR 0008, section 4).
 * Every product and every buyer of the grid is listed, with 0 when they have nothing: the screen hides the empty ones.
 */
export function summarize(grid: PurchaseGridDto): PurchaseSummaryDto {
  const products = new Map(grid.products.map((p) => [p.id, p]));
  const bought = new Map<number, bigint>();
  // Sums of the rounded lines: the totals by product and by buyer are then equal.
  const productCents = new Map<number, number>();
  const productWeight = new Map<number, bigint>();
  const position = new Map(grid.products.map((p, i) => [p.id, i]));
  const lines = new Map<number, PurchaseSummaryDto['buyers'][number]['lines']>(
    grid.users.map((u) => [u.id, []]),
  );
  const buyerWeight = new Map<number, bigint>();
  const buyerCents = new Map<number, number>();
  for (const q of grid.quantities) {
    const product = products.get(q.productId);
    const quantity = milli(q.quantity);
    if (!product || !lines.has(q.userId)) continue;
    const cents = lineCents(product.priceCents, quantity);
    bought.set(q.productId, (bought.get(q.productId) ?? 0n) + quantity);
    lines.get(q.userId)!.push({
      productId: q.productId,
      quantity: q.quantity,
      amountCents: cents,
    });
    buyerCents.set(q.userId, (buyerCents.get(q.userId) ?? 0) + cents);
    productCents.set(q.productId, (productCents.get(q.productId) ?? 0) + cents);
    // A product with no weight counts for 0 kg.
    if (product.unitWeight) {
      const kg = weight(quantity, milli(product.unitWeight));
      buyerWeight.set(q.userId, (buyerWeight.get(q.userId) ?? 0n) + kg);
      productWeight.set(
        q.productId,
        (productWeight.get(q.productId) ?? 0n) + kg,
      );
    }
  }
  // The grid gives the purchases in the order of the database: lines follow the order of the products.
  for (const l of lines.values())
    l.sort((a, b) => position.get(a.productId)! - position.get(b.productId)!);
  let totalWeight = 0n;
  let totalCents = 0;
  const byProduct = grid.products.map((p) => {
    const quantity = bought.get(p.id) ?? 0n;
    const perPackage = p.packageQuantity ? milli(p.packageQuantity) : 0n;
    const kg = p.unitWeight ? (productWeight.get(p.id) ?? 0n) : null;
    const amountCents = productCents.get(p.id) ?? 0;
    totalCents += amountCents;
    totalWeight += kg ?? 0n;
    return {
      productId: p.id,
      name: p.name,
      unit: p.unit,
      priceCents: p.priceCents,
      quantity: text(quantity),
      // The cartons to order: the last one may be partly full.
      packages:
        perPackage > 0n
          ? Number((quantity + perPackage - 1n) / perPackage)
          : null,
      weightKg: kg === null ? null : text(kg),
      amountCents,
    };
  });
  return {
    products: byProduct,
    buyers: grid.users.map((u) => ({
      userId: u.id,
      firstName: u.firstName,
      lastName: u.lastName,
      subgroupId: u.subgroupId,
      weightKg: text(buyerWeight.get(u.id) ?? 0n),
      amountCents: buyerCents.get(u.id) ?? 0,
      lines: lines.get(u.id)!,
    })),
    totals: { weightKg: text(totalWeight), amountCents: totalCents },
  };
}
