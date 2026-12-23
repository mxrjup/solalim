import {
  BadRequestException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DeliveryState, Prisma } from '../../generated/prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { coded } from '../common/coded-error';
import { PrismaService } from '../prisma/prisma.service';
import { type Context, DeliveryService } from './delivery.service';
import type {
  MyPurchaseDto,
  PurchaseGridDto,
  PurchaseGridQueryDto,
  PurchaseRequestDto,
} from './dto/purchase.dto';
import type { CrosstabDto } from './dto/crosstab.dto';
import type { DeliveryListQueryDto } from './dto/delivery.dto';
import type { PurchaseSummaryDto } from './dto/summary.dto';
import { summarize } from './purchase-summary';
import { fitQuantity } from './purchase-quota';
import { ProductService } from './product.service';

const NOTHING = new Prisma.Decimal(0);

const forbidden = () => coded(403, 'Forbidden', 'Forbidden', 'FORBIDDEN');

/** The states in which a manager writes purchases (A, B, C); a buyer only in B. */
const MANAGED: DeliveryState[] = ['PREPARATION', 'OPEN', 'ADMINS'];

/** Purchases of a delivery (P15: C6, C7, C8, G9; ADR 0008, section 4). */
@Injectable()
export class PurchaseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly deliveries: DeliveryService,
    private readonly products: ProductService,
  ) {}

  /** C8: what the caller ordered in this delivery. Any state the caller may see. */
  async mine(user: AuthUser, deliveryId: number): Promise<MyPurchaseDto[]> {
    await this.deliveries.visible(user, deliveryId);
    return this.listOf(this.prisma, deliveryId, user.id);
  }

  /** C6, C7: the caller orders in a delivery in state B. */
  async saveMine(
    user: AuthUser,
    deliveryId: number,
    dto: PurchaseRequestDto,
  ): Promise<MyPurchaseDto[]> {
    const { row, ctx } = await this.deliveries.visible(user, deliveryId);
    // Only a buyer of the network orders, whatever else they are (ADR 0008, section 4).
    if (!ctx.buyer) throw forbidden();
    this.deliveries.assertActive(ctx);
    return this.save(user, row.id, user.id, dto, ['OPEN'], false);
  }

  /** G9: a manager, the linked producer or the regulator of a subgroup writes the purchases of a member. */
  async saveFor(
    user: AuthUser,
    deliveryId: number,
    userId: number,
    dto: PurchaseRequestDto,
  ): Promise<MyPurchaseDto[]> {
    const { row, ctx } = await this.deliveries.visible(user, deliveryId);
    const scope = this.scope(user, row, ctx);
    this.deliveries.assertActive(ctx);
    const member = await this.prisma.networkMembership.findFirst({
      where: {
        userId,
        networkId: row.networkId,
        validUntil: null,
        isBuyer: true,
        user: { active: true },
      },
      select: { subgroupId: true },
    });
    // Someone who left the network or was deactivated: a manager may still remove their purchases (all quantities 0),
    // which frees the quota, the product and the delivery.
    const removal =
      !member &&
      scope === 'all' &&
      dto.items.length > 0 &&
      dto.items.every((item) => new Prisma.Decimal(item.quantity).isZero());
    // 404 also for a member of another subgroup: a regulator does not learn who is there.
    if (
      !removal &&
      (!member ||
        (scope !== 'all' &&
          (member.subgroupId === null || !scope.includes(member.subgroupId))))
    )
      throw new NotFoundException('Buyer not found');
    return this.save(user, row.id, userId, dto, MANAGED, true);
  }

  /** G9: the grid « products × members ». A regulator sees only their subgroups. */
  async grid(
    user: AuthUser,
    deliveryId: number,
    query: PurchaseGridQueryDto,
  ): Promise<PurchaseGridDto> {
    const { row, ctx } = await this.deliveries.visible(user, deliveryId);
    return this.readGrid(user, row, ctx, query);
  }

  private async readGrid(
    user: AuthUser,
    row: { id: number; networkId: number; producerId: number | null },
    ctx: Context,
    query: PurchaseGridQueryDto,
  ): Promise<PurchaseGridDto> {
    const deliveryId = row.id;
    const scope = this.scope(user, row, ctx);
    const wanted = query.subgroupId;
    if (scope !== 'all' && wanted !== undefined && !scope.includes(wanted))
      throw forbidden();
    const limited = scope !== 'all' || wanted !== undefined;
    const memberships = await this.prisma.networkMembership.findMany({
      where: {
        networkId: row.networkId,
        validUntil: null,
        isBuyer: true,
        user: { active: true },
        ...(wanted !== undefined
          ? { subgroupId: wanted }
          : scope !== 'all'
            ? { subgroupId: { in: scope } }
            : {}),
      },
      select: {
        subgroupId: true,
        user: { select: { id: true, firstName: true, lastName: true } },
      },
    });
    const users = new Map(
      memberships.map((m) => [
        m.user.id,
        { ...m.user, subgroupId: m.subgroupId },
      ]),
    );
    const purchases = await this.prisma.purchase.findMany({
      where: {
        product: { deliveryId },
        ...(limited ? { userId: { in: [...users.keys()] } } : {}),
      },
      select: {
        userId: true,
        productId: true,
        quantity: true,
        user: { select: { id: true, firstName: true, lastName: true } },
      },
    });
    // Someone who left the network keeps their purchases in the grid of the whole delivery.
    for (const p of purchases)
      if (!users.has(p.userId))
        users.set(p.userId, { ...p.user, subgroupId: null });
    return {
      users: [...users.values()].sort(
        (a, b) =>
          a.lastName.localeCompare(b.lastName, 'fr') ||
          a.firstName.localeCompare(b.firstName, 'fr') ||
          a.id - b.id,
      ),
      products: await this.products.list(deliveryId),
      quantities: purchases.map((p) => ({
        userId: p.userId,
        productId: p.productId,
        quantity: p.quantity.toFixed(3),
      })),
    };
  }

  /** G11: the totals of the grid the caller may read (same rights, same `subgroupId` filter). */
  async summary(
    user: AuthUser,
    deliveryId: number,
    query: PurchaseGridQueryDto,
  ): Promise<PurchaseSummaryDto> {
    return summarize(await this.grid(user, deliveryId, query));
  }

  /**
   * T3: one line in the action log for each download (a file holds names of people): who, which delivery
   * (or network), which file. No name in `details`. In a support session the author is the admin, not the member (ADR 0005, section 9).
   */
  async logExport(
    user: AuthUser,
    target: { type: 'Delivery' | 'Network'; id: number },
    file: string,
  ): Promise<void> {
    await this.prisma.journalEntry.create({
      data: {
        action: 'EXPORT_DOWNLOADED',
        authorId: user.impersonatedBy?.id ?? user.id,
        targetType: target.type,
        targetId: target.id,
        details: { file },
      },
    });
  }

  /** G11 exports: the delivery name and the totals, from one read of the delivery. */
  async summaryExport(
    user: AuthUser,
    deliveryId: number,
    query: PurchaseGridQueryDto,
  ): Promise<{ name: string; summary: PurchaseSummaryDto; partial: boolean }> {
    const { row, ctx } = await this.deliveries.visible(user, deliveryId);
    const grid = await this.readGrid(user, row, ctx, query);
    // Only some subgroups: a regulator, or a manager who asked for one. The file says so.
    const partial =
      this.scope(user, row, ctx) !== 'all' || query.subgroupId !== undefined;
    return {
      name: partial ? `${row.name} (extrait : sous-groupes)` : row.name,
      summary: summarize(grid),
      partial,
    };
  }

  /**
   * G12: the amounts of each buyer in each delivery of one page of the list (the same rights as the summary of each
   * delivery: a regulator sees their subgroups, a producer their deliveries). A delivery the caller may not read is
   * left out; 403 if none can be read. A buyer who left the network and has purchases is listed too (as in the grid).
   */
  async crosstab(
    user: AuthUser,
    networkId: number,
    query: DeliveryListQueryDto,
  ): Promise<CrosstabDto> {
    const page = await this.deliveries.list(user, networkId, query);
    const deliveries: CrosstabDto['deliveries'] = [];
    const sums: PurchaseSummaryDto[] = [];
    for (const d of page.items) {
      try {
        sums.push((await this.summaryExport(user, d.id, {})).summary);
        deliveries.push({ id: d.id, name: d.name, state: d.state });
      } catch (error) {
        if (!(error instanceof HttpException) || error.getStatus() !== 403)
          throw error;
      }
    }
    if (page.items.length && !deliveries.length) throw forbidden();
    const buyers = new Map<number, CrosstabDto['buyers'][number]>();
    sums.forEach((summary, i) => {
      for (const b of summary.buyers) {
        if (!b.lines.length) continue;
        const row = buyers.get(b.userId) ?? {
          userId: b.userId,
          firstName: b.firstName,
          lastName: b.lastName,
          amounts: deliveries.map(() => null),
          totalCents: 0,
        };
        row.amounts[i] = b.amountCents;
        row.totalCents += b.amountCents;
        buyers.set(b.userId, row);
      }
    });
    return {
      deliveries,
      total: page.total,
      pageSize: page.pageSize,
      buyers: [...buyers.values()].sort(
        (a, b) =>
          a.lastName.localeCompare(b.lastName, 'fr') ||
          a.firstName.localeCompare(b.firstName, 'fr') ||
          a.userId - b.userId,
      ),
      totals: {
        amounts: sums.map((s) => s.totals.amountCents),
        totalCents: sums.reduce((n, s) => n + s.totals.amountCents, 0),
      },
    };
  }

  /** `'all'` for a manager and the linked producer, else the subgroups the caller regulates; 403 for anyone else. */
  private scope(
    user: AuthUser,
    row: { producerId: number | null },
    ctx: Context,
  ): 'all' | number[] {
    if (ctx.manager || (ctx.producer && row.producerId === user.id))
      return 'all';
    if (ctx.regulates.length) return ctx.regulates;
    throw forbidden();
  }

  /**
   * Writes the wanted quantities of `buyerId`. The delivery row is locked first, in one of `states` (else 409
   * `DELIVERY_STATE`, also when a freeze comes meanwhile), then the products by growing id: two buyers cannot go
   * over a quota together, and cannot wait on each other (ADR 0008, section 4).
   */
  private async save(
    user: AuthUser,
    deliveryId: number,
    buyerId: number,
    dto: PurchaseRequestDto,
    states: DeliveryState[],
    onBehalf: boolean,
  ): Promise<MyPurchaseDto[]> {
    const ids = dto.items.map((item) => item.productId);
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: number }[]>`
        SELECT id FROM "Delivery"
        WHERE id = ${deliveryId} AND state::text IN (${Prisma.join(states)})
        FOR UPDATE`;
      if (!locked.length)
        throw coded(
          409,
          'The delivery cannot take purchases now: reload it',
          'Conflict',
          'DELIVERY_STATE',
        );
      const adjusted = new Set<number>();
      // What changed, product by product (no person: ADR 0005, section 8).
      const changes: { productId: number; from: string; to: string }[] = [];
      if (ids.length) {
        const products = await tx.$queryRaw<
          {
            id: number;
            quota: Prisma.Decimal | null;
            quantum: Prisma.Decimal;
          }[]
        >`SELECT id, quota, quantum FROM "Product"
          WHERE id IN (${Prisma.join(ids)}) AND "deliveryId" = ${deliveryId}
          ORDER BY id FOR UPDATE`;
        if (products.length !== ids.length)
          throw new BadRequestException([
            'productId must be a product of this delivery',
          ]);
        const byId = new Map(products.map((p) => [p.id, p]));
        const mine = new Map(
          (
            await tx.purchase.findMany({
              where: { productId: { in: ids }, userId: buyerId },
              select: { productId: true, quantity: true },
            })
          ).map((p) => [p.productId, p.quantity]),
        );
        const others = new Map(
          (
            await tx.purchase.groupBy({
              by: ['productId'],
              where: { productId: { in: ids }, userId: { not: buyerId } },
              _sum: { quantity: true },
            })
          ).map((r) => [r.productId, r._sum.quantity ?? NOTHING]),
        );
        for (const item of dto.items) {
          const product = byId.get(item.productId)!;
          const wanted = new Prisma.Decimal(item.quantity);
          if (!wanted.mod(product.quantum).isZero())
            throw new BadRequestException([
              'quantity must be a multiple of the quantum',
            ]);
          const room =
            product.quota === null
              ? null
              : product.quota.minus(others.get(item.productId) ?? NOTHING);
          const kept = fitQuantity(wanted, room, product.quantum);
          if (kept.lt(wanted)) adjusted.add(item.productId);
          const before = mine.get(item.productId);
          if (kept.isZero()) {
            if (before) {
              await tx.purchase.delete({
                where: {
                  productId_userId: {
                    productId: item.productId,
                    userId: buyerId,
                  },
                },
              });
              changes.push({
                productId: item.productId,
                from: before.toFixed(3),
                to: '0.000',
              });
            }
          } else if (!before?.eq(kept)) {
            await tx.purchase.upsert({
              where: {
                productId_userId: {
                  productId: item.productId,
                  userId: buyerId,
                },
              },
              create: {
                productId: item.productId,
                userId: buyerId,
                quantity: kept,
              },
              update: { quantity: kept },
            });
            changes.push({
              productId: item.productId,
              from: (before ?? NOTHING).toFixed(3),
              to: kept.toFixed(3),
            });
          }
        }
      }
      // Nothing is written to the journal when nothing changed.
      if (changes.length)
        await tx.journalEntry.create({
          data: {
            action: 'PURCHASES_UPDATED',
            authorId: user.id,
            targetType: 'User',
            targetId: buyerId,
            details: { deliveryId, onBehalf, changes },
          },
        });
      const now = await this.listOf(tx, deliveryId, buyerId, adjusted);
      // A purchase reduced to nothing is no longer in the list: the answer still says it.
      for (const productId of adjusted)
        if (!now.some((p) => p.productId === productId))
          now.push({ productId, quantity: '0.000', adjusted: true });
      return now;
    });
  }

  private async listOf(
    db: Pick<PrismaService, 'purchase'>,
    deliveryId: number,
    userId: number,
    adjusted = new Set<number>(),
  ): Promise<MyPurchaseDto[]> {
    const rows = await db.purchase.findMany({
      where: { userId, product: { deliveryId } },
      select: { productId: true, quantity: true },
      orderBy: [{ product: { position: 'asc' } }, { productId: 'asc' }],
    });
    return rows.map((r) => ({
      productId: r.productId,
      quantity: r.quantity.toFixed(3),
      adjusted: adjusted.has(r.productId),
    }));
  }
}
