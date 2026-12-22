import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { PrismaService } from '../prisma/prisma.service';
import type {
  HistoryDeliveryDto,
  HistoryNetworkDto,
  MyRankDto,
  PurchaseHistoryDto,
  RankingPageDto,
  RankingQueryDto,
} from './dto/history.dto';

export const RANKING_PAGE_SIZE = 50;

/** `quantity × price`, rounded to the cent (half up). */
export const lineCents = (quantity: Prisma.Decimal, priceCents: number) =>
  quantity
    .mul(priceCents)
    .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP)
    .toNumber();

/**
 * The totals of the ranking, one row per account: the sum of `quantity × price`, rounded to the cent line by line, over
 * the deliveries that are frozen or finished, for active accounts (ADR 0008, section 7). Same rounding as `lineCents`.
 */
const TOTALS = Prisma.sql`
  SELECT pu."userId" AS "userId",
         SUM(ROUND(pu.quantity * p."priceCents"))::bigint AS total
  FROM "Purchase" pu
    JOIN "Product" p ON p.id = pu."productId"
    JOIN "Delivery" d ON d.id = p."deliveryId"
    JOIN "User" au ON au.id = pu."userId"
  WHERE d.state::text IN ('FROZEN', 'TERMINATED') AND au.active
  GROUP BY pu."userId"`;

/** Purchase history of the caller (C9) and ranking of the buyers (C10, A8). */
@Injectable()
export class PurchaseHistoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionService,
  ) {}

  /**
   * Every purchase of the caller, newest delivery first. A delivery still in preparation is left out (the buyer does
   * not see it). shortcut: no pagination, a buyer has some hundreds of lines in a year; add one if it grows.
   */
  async history(user: AuthUser): Promise<PurchaseHistoryDto> {
    const rows = await this.prisma.purchase.findMany({
      where: {
        userId: user.id,
        product: { delivery: { state: { not: 'PREPARATION' } } },
      },
      select: {
        quantity: true,
        product: {
          select: {
            id: true,
            name: true,
            unit: true,
            priceCents: true,
            delivery: {
              select: {
                id: true,
                name: true,
                state: true,
                distributionDate: true,
                network: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
      orderBy: [
        { product: { delivery: { id: 'desc' } } },
        { product: { position: 'asc' } },
        { product: { id: 'asc' } },
      ],
    });
    const networks = new Map<number, HistoryNetworkDto>();
    const deliveries = new Map<number, HistoryDeliveryDto>();
    for (const { quantity, product } of rows) {
      const d = product.delivery;
      let network = networks.get(d.network.id);
      if (!network)
        networks.set(
          d.network.id,
          (network = {
            id: d.network.id,
            name: d.network.name,
            deliveries: [],
            totalCents: 0,
          }),
        );
      let delivery = deliveries.get(d.id);
      if (!delivery) {
        deliveries.set(
          d.id,
          (delivery = {
            id: d.id,
            name: d.name,
            state: d.state,
            distributionDate:
              d.distributionDate?.toISOString().slice(0, 10) ?? null,
            items: [],
            totalCents: 0,
          }),
        );
        network.deliveries.push(delivery);
      }
      const totalCents = lineCents(quantity, product.priceCents);
      delivery.items.push({
        productId: product.id,
        name: product.name,
        unit: product.unit,
        priceCents: product.priceCents,
        quantity: quantity.toFixed(3),
        totalCents,
      });
      delivery.totalCents += totalCents;
      network.totalCents += totalCents;
    }
    // The network of the newest delivery first, as the rows come.
    const list = [...networks.values()];
    return {
      networks: list,
      totalCents: list.reduce((sum, n) => sum + n.totalCents, 0),
    };
  }

  /** C10: the rank of the caller. Accounts with the same total share a rank. */
  async myRank(user: AuthUser): Promise<MyRankDto> {
    const rows = await this.prisma.$queryRaw<{ rank: bigint; total: bigint }[]>`
      WITH totals AS (${TOTALS}),
           ranked AS (SELECT "userId", total, RANK() OVER (ORDER BY total DESC) AS rank FROM totals)
      SELECT rank, total FROM ranked WHERE "userId" = ${user.id}`;
    const mine = rows[0];
    return mine
      ? { rank: Number(mine.rank), totalCents: Number(mine.total) }
      : { rank: null, totalCents: 0 };
  }

  /** A8: every account with a total, best first. National admin only (403). */
  async ranking(
    user: AuthUser,
    query: RankingQueryDto,
  ): Promise<RankingPageDto> {
    this.permissions.assertNational(user);
    const page = query.page ?? 1;
    const rows = await this.prisma.$queryRaw<
      {
        rank: bigint;
        userId: number;
        firstName: string;
        lastName: string;
        total: bigint;
        count: bigint;
      }[]
    >`
      WITH totals AS (${TOTALS}),
           ranked AS (SELECT "userId", total, RANK() OVER (ORDER BY total DESC) AS rank FROM totals)
      SELECT r.rank, r."userId", u."firstName", u."lastName", r.total,
             (SELECT COUNT(*) FROM ranked) AS count
      FROM ranked r JOIN "User" u ON u.id = r."userId"
      ORDER BY r.rank, r."userId"
      LIMIT ${RANKING_PAGE_SIZE} OFFSET ${(page - 1) * RANKING_PAGE_SIZE}`;
    return {
      items: rows.map((r) => ({
        rank: Number(r.rank),
        userId: r.userId,
        firstName: r.firstName,
        lastName: r.lastName,
        totalCents: Number(r.total),
      })),
      // An empty page tells nothing about the count: read it again only when asked beyond the end.
      total: rows.length ? Number(rows[0].count) : await this.rankedCount(),
      pageSize: RANKING_PAGE_SIZE,
    };
  }

  private async rankedCount(): Promise<number> {
    const [row] = await this.prisma.$queryRaw<{ count: bigint }[]>`
      WITH totals AS (${TOTALS}) SELECT COUNT(*) AS count FROM totals`;
    return Number(row?.count ?? 0);
  }
}
