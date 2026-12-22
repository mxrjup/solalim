import { Prisma } from '../../generated/prisma/client';

type Decimal = Prisma.Decimal;
const zero = new Prisma.Decimal(0);

/** Rounds down to a multiple of the quantum; never below 0. */
export const roundDown = (value: Decimal, quantum: Decimal): Decimal =>
  value.lte(0) ? zero : value.div(quantum).floor().mul(quantum);

/**
 * The quantity kept for a purchase of `wanted`, when `room` is left under the quota (`null` = no quota):
 * the room, rounded down to the quantum, when the demand is bigger. 0 when nothing fits (C7).
 */
export const fitQuantity = (
  wanted: Decimal,
  room: Decimal | null,
  quantum: Decimal,
): Decimal =>
  room === null || wanted.lte(room) ? wanted : roundDown(room, quantum);

/**
 * A quota went below the total ordered: the most recent purchases are reduced, then removed, until
 * the total fits (`set_limit` of the current app). `purchases` come newest first. `to` is 0 for a removal.
 */
export function reduceToQuota(
  purchases: { id: number; userId: number; quantity: Decimal }[],
  quota: Decimal,
  quantum: Decimal,
): { id: number; userId: number; from: Decimal; to: Decimal }[] {
  let excess = purchases
    .reduce((sum, p) => sum.plus(p.quantity), zero)
    .minus(quota);
  const changes: { id: number; userId: number; from: Decimal; to: Decimal }[] =
    [];
  for (const p of purchases) {
    if (excess.lte(0)) break;
    const to = roundDown(p.quantity.minus(excess), quantum);
    excess = excess.minus(p.quantity.minus(to));
    changes.push({ id: p.id, userId: p.userId, from: p.quantity, to });
  }
  return changes;
}
