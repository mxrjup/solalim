import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DeliveryState, Prisma } from '../../generated/prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { coded } from '../common/coded-error';
import { PrismaService } from '../prisma/prisma.service';
import type {
  DeliveryDto,
  DeliveryListQueryDto,
  DeliveryPageDto,
  DeliveryCreateDto,
  DeliveryRequestDto,
} from './dto/delivery.dto';

export const DELIVERY_PAGE_SIZE = 10;

const select = {
  id: true,
  networkId: true,
  name: true,
  state: true,
  producerId: true,
  description: true,
  freezeDate: true,
  distributionDate: true,
  producer: { select: { id: true, firstName: true, lastName: true } },
} as const;

type Row = Prisma.DeliveryGetPayload<{ select: typeof select }>;

/** A producer moves a delivery forward one step: A to B to D to E (ADR 0008, section 2). */
const PRODUCER_NEXT: Partial<Record<DeliveryState, DeliveryState>> = {
  PREPARATION: 'OPEN',
  OPEN: 'FROZEN',
  FROZEN: 'TERMINATED',
};

const day = (date: Date | null) =>
  date ? date.toISOString().slice(0, 10) : null;

const toDto = (row: Row, purchaseCount = 0): DeliveryDto => ({
  id: row.id,
  networkId: row.networkId,
  name: row.name,
  state: row.state,
  producer: row.producer,
  description: row.description,
  freezeDate: day(row.freezeDate),
  distributionDate: day(row.distributionDate),
  purchaseCount,
});

const forbidden = () => coded(403, 'Forbidden', 'Forbidden', 'FORBIDDEN');

/** Today in Paris, as AAAA-MM-JJ. */
const today = () =>
  new Date(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(
      new Date(),
    ),
  );

/** « Janvier 2027 », the default name of a new delivery (inventory P2). */
const defaultName = () => {
  const name = new Intl.DateTimeFormat('fr-FR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Paris',
  }).format(new Date());
  return name.charAt(0).toUpperCase() + name.slice(1);
};

/** What the caller is in one network. */
export interface Context {
  network: { id: number; communeId: number | null; active: boolean };
  /** Referent of the network, regional admin of its region or national admin. */
  manager: boolean;
  member: boolean;
  producer: boolean;
  /** A current buyer of the network (the right to order, ADR 0008, section 4). */
  buyer: boolean;
  /** The subgroups the caller regulates (empty when not a regulator). */
  regulates: number[];
}

/** Deliveries of a network and their life cycle (ADR 0008, sections 2 and 8). */
@Injectable()
export class DeliveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionService,
  ) {}

  /** Members and managers: the deliveries they may see (state A only for a manager or the linked producer). */
  async list(
    user: AuthUser,
    networkId: number,
    query: DeliveryListQueryDto,
  ): Promise<DeliveryPageDto> {
    const ctx = await this.context(user, networkId);
    if (!ctx.manager && !ctx.member)
      throw new NotFoundException('Network not found');
    const visible: Prisma.DeliveryWhereInput = ctx.manager
      ? {}
      : {
          OR: [
            { state: { not: 'PREPARATION' } },
            ...(ctx.producer
              ? [{ state: 'PREPARATION' as const, producerId: user.id }]
              : []),
          ],
        };
    const where: Prisma.DeliveryWhereInput = {
      AND: [
        { networkId },
        visible,
        query.state ? { state: { in: query.state } } : {},
        // Mine: linked to me as a producer, or with a purchase of mine.
        query.scope === 'mine'
          ? {
              OR: [
                { producerId: user.id },
                {
                  products: {
                    some: { purchases: { some: { userId: user.id } } },
                  },
                },
              ],
            }
          : {},
      ],
    };
    const page = query.page ?? 1;
    const [rows, total] = await Promise.all([
      this.prisma.delivery.findMany({
        where,
        select,
        orderBy: { id: 'desc' },
        skip: (page - 1) * DELIVERY_PAGE_SIZE,
        take: DELIVERY_PAGE_SIZE,
      }),
      this.prisma.delivery.count({ where }),
    ]);
    const counts = await this.purchaseCounts(
      this.prisma,
      rows.map((row) => row.id),
    );
    return {
      items: rows.map((row) => toDto(row, counts.get(row.id))),
      total,
      pageSize: DELIVERY_PAGE_SIZE,
    };
  }

  /** The delivery row for the product routes, when the caller may change it (404 if hidden, 403 if not a manager or the linked producer). */
  async writable(user: AuthUser, id: number): Promise<Row> {
    const { row, ctx } = await this.visible(user, id);
    this.assertCanChange(user, row, ctx);
    return row;
  }

  /** 404 for a delivery the caller may not see (hidden network, state A of someone else, not a member). */
  async get(user: AuthUser, id: number): Promise<DeliveryDto> {
    const { row } = await this.visible(user, id);
    const counts = await this.purchaseCounts(this.prisma, [id]);
    return toDto(row, counts.get(id));
  }

  /** How many purchases each delivery has (`DeliveryDto.purchaseCount`). */
  private async purchaseCounts(
    db: Pick<PrismaService, '$queryRaw'>,
    ids: number[],
  ): Promise<Map<number, number>> {
    if (!ids.length) return new Map();
    const rows = await db.$queryRaw<{ deliveryId: number; count: bigint }[]>`
      SELECT p."deliveryId", COUNT(*) AS count
      FROM "Purchase" pu JOIN "Product" p ON p.id = pu."productId"
      WHERE p."deliveryId" IN (${Prisma.join(ids)})
      GROUP BY p."deliveryId"`;
    return new Map(rows.map((r) => [r.deliveryId, Number(r.count)]));
  }

  async create(
    user: AuthUser,
    networkId: number,
    dto: DeliveryCreateDto,
  ): Promise<DeliveryDto> {
    const ctx = await this.context(user, networkId);
    if (!ctx.manager && !ctx.producer) {
      if (ctx.member) throw forbidden();
      throw new NotFoundException('Network not found');
    }
    this.assertActive(ctx);
    // A producer's delivery is linked to them; a manager may choose, or link themselves if a producer.
    if (!ctx.manager) this.assertOwnProducer(user, dto.producerId);
    const producerId = ctx.manager
      ? await this.checkedProducer(
          networkId,
          dto.producerId === undefined
            ? ctx.producer
              ? user.id
              : null
            : dto.producerId,
        )
      : user.id;
    // The delivery to copy: one of a network the caller manages, or one of their own (P12, P2). 404 if hidden, 403 if not theirs.
    const source =
      dto.copyFromId === undefined
        ? null
        : await this.writable(user, dto.copyFromId);
    return this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const created = await tx.delivery.create({
          data: {
            networkId,
            name: dto.name ?? source?.name ?? defaultName(),
            producerId,
            description: dto.description ?? source?.description,
            freezeDate: toDate(dto.freezeDate),
            distributionDate: toDate(dto.distributionDate),
          },
          select,
        });
        if (source) await this.copyProducts(tx, source.id, created.id);
        await this.log(tx, 'DELIVERY_CREATED', user, created.id);
        return toDto(created);
      }),
    );
  }

  /** The products of `from`, in order, without quota and without purchase; the images are shared (ADR 0008, section 3). */
  private async copyProducts(
    tx: Prisma.TransactionClient,
    from: number,
    to: number,
  ) {
    // Lock first: a product of the source deleted or changed meanwhile waits for this transaction, so its image is not removed under the copy.
    await tx.$queryRaw`SELECT id FROM "Product" WHERE "deliveryId" = ${from} ORDER BY id FOR SHARE`;
    const products = await tx.product.findMany({
      where: { deliveryId: from },
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
      select: {
        name: true,
        priceCents: true,
        unit: true,
        packageQuantity: true,
        quantum: true,
        unitWeight: true,
        description: true,
        imageKey: true,
      },
    });
    await tx.product.createMany({
      data: products.map((p, position) => ({ ...p, deliveryId: to, position })),
    });
  }

  /** Only in state A, B or C (409 DELIVERY_STATE). A producer changes only their own deliveries and never the linked producer. */
  async update(
    user: AuthUser,
    id: number,
    dto: DeliveryRequestDto,
  ): Promise<DeliveryDto> {
    const { row, ctx } = await this.visible(user, id);
    this.assertCanChange(user, row, ctx);
    if (row.state === 'FROZEN' || row.state === 'TERMINATED')
      throw coded(
        409,
        'The delivery can no longer be changed',
        'Conflict',
        'DELIVERY_STATE',
      );
    if (!ctx.manager) this.assertOwnProducer(user, dto.producerId);
    // A producer who lost the role stays linked: only a new link is checked.
    const producerId =
      dto.producerId === undefined || dto.producerId === row.producerId
        ? undefined
        : await this.checkedProducer(row.networkId, dto.producerId);
    return this.write(
      () =>
        this.prisma.$transaction(async (tx) => {
          const updated = await tx.delivery.update({
            // State and producer are part of the filter: a freeze or a new producer meanwhile makes this a 409.
            where: { id, state: row.state, producerId: row.producerId },
            data: {
              name: dto.name,
              producerId,
              description: dto.description,
              freezeDate: toDate(dto.freezeDate),
              distributionDate: toDate(dto.distributionDate),
            },
            select,
          });
          await this.log(tx, 'DELIVERY_UPDATED', user, id);
          const counts = await this.purchaseCounts(tx, [id]);
          return toDto(updated, counts.get(id));
        }),
      false,
      // The linked producer account was erased between the check and the write.
      () =>
        new BadRequestException([
          'producerId must be a producer of this network',
        ]),
    );
  }

  /** A manager goes to any state. The linked producer goes A to B to D to E, one step at a time. */
  async changeState(
    user: AuthUser,
    id: number,
    state: DeliveryState,
  ): Promise<DeliveryDto> {
    const { row, ctx } = await this.visible(user, id);
    this.assertCanChange(user, row, ctx);
    if (state === row.state) return this.get(user, id);
    if (!ctx.manager && PRODUCER_NEXT[row.state] !== state) throw forbidden();
    if (state === 'OPEN') this.assertActive(ctx);
    return this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const updated = await tx.delivery.update({
          where: {
            id,
            state: row.state,
            producerId: row.producerId,
            freezeDate: row.freezeDate,
          },
          data: {
            state,
            // Freezing fills an empty freeze date with today (G8).
            ...(state === 'FROZEN' &&
              !row.freezeDate && { freezeDate: today() }),
          },
          select,
        });
        await tx.journalEntry.create({
          data: {
            action: 'DELIVERY_STATE_CHANGED',
            authorId: user.id,
            targetType: 'Delivery',
            targetId: id,
            details: { from: row.state, to: state, auto: false },
          },
        });
        const counts = await this.purchaseCounts(tx, [id]);
        return toDto(updated, counts.get(id));
      }),
    );
  }

  async delete(user: AuthUser, id: number): Promise<void> {
    const { row, ctx } = await this.visible(user, id);
    this.assertCanChange(user, row, ctx);
    await this.write(
      () =>
        this.prisma.$transaction(async (tx) => {
          // The row lock makes a purchase in progress finish first (it locks the same row): the count is then final.
          await tx.$queryRaw`SELECT id FROM "Delivery" WHERE id = ${id} FOR UPDATE`;
          if ((await this.purchaseCounts(tx, [id])).has(id))
            throw coded(
              409,
              'The delivery has purchases',
              'Conflict',
              'DELIVERY_NOT_EMPTY',
            );
          await tx.delivery.delete({
            where: { id, producerId: row.producerId },
          });
          await this.log(tx, 'DELIVERY_DELETED', user, id);
        }),
      true,
    );
  }

  /**
   * Archives (P20, G10): deletes the finished (state E) deliveries of a network that have no purchase.
   * A manager: all of them. A producer: only their own. Anyone else: 404 if not a member, else 403.
   */
  async deleteEmpty(
    user: AuthUser,
    networkId: number,
  ): Promise<{ deleted: number }> {
    const ctx = await this.context(user, networkId);
    if (!ctx.manager && !ctx.producer) {
      if (!ctx.member) throw new NotFoundException('Network not found');
      throw forbidden();
    }
    // The same filter is read again at each delete: a finished delivery takes no new purchase (its row is locked by any purchase write).
    const where: Prisma.DeliveryWhereInput = {
      networkId,
      state: 'TERMINATED',
      products: { none: { purchases: { some: {} } } },
      ...(!ctx.manager && { producerId: user.id }),
    };
    return this.prisma.$transaction(async (tx) => {
      const ids = (
        await tx.delivery.findMany({ where, select: { id: true } })
      ).map((row) => row.id);
      let deleted = 0;
      for (const id of ids) {
        // The same filter again: a delivery changed or deleted meanwhile is kept and not journaled.
        const { count } = await tx.delivery.deleteMany({
          where: { AND: [where, { id }] },
        });
        if (!count) continue;
        deleted += count;
        await this.log(tx, 'DELIVERY_DELETED', user, id);
      }
      return { deleted };
    });
  }

  /** The network if the caller may see it (404 otherwise), and what the caller is in it. */
  private async context(user: AuthUser, networkId: number): Promise<Context> {
    const network = await this.prisma.network.findFirst({
      where: { AND: [{ id: networkId }, this.permissions.networkScope(user)] },
      select: { id: true, communeId: true, active: true },
    });
    if (!network) throw new NotFoundException('Network not found');
    const manager = await this.permissions
      .assertNetwork(user, 'edit', network)
      .then(() => true)
      .catch((error: unknown) => {
        if (error instanceof ForbiddenException) return false;
        throw error;
      });
    const memberships = await this.prisma.networkMembership.findMany({
      where: { userId: user.id, networkId, validUntil: null },
      select: {
        isBuyer: true,
        isRegulator: true,
        isProducer: true,
        subgroupId: true,
      },
    });
    return {
      network,
      manager,
      // A candidate alone (no role yet) is not a member (ADR 0008, section 8).
      member: memberships.some(
        (m) => m.isBuyer || m.isRegulator || m.isProducer,
      ),
      producer: memberships.some((m) => m.isProducer),
      buyer: memberships.some((m) => m.isBuyer),
      regulates: memberships.flatMap((m) =>
        m.isRegulator && m.subgroupId !== null ? [m.subgroupId] : [],
      ),
    };
  }

  /** The delivery and the caller's place in its network. 404 if the caller may not see it (ADR 0008, section 8). */
  async visible(user: AuthUser, id: number) {
    const row = await this.prisma.delivery.findUnique({
      where: { id },
      select,
    });
    const notFound = () => new NotFoundException('Delivery not found');
    if (!row) throw notFound();
    const ctx = await this.context(user, row.networkId).catch(
      (error: unknown) => {
        throw error instanceof NotFoundException ? notFound() : error;
      },
    );
    const canSee =
      ctx.manager ||
      (row.state === 'PREPARATION'
        ? ctx.producer && row.producerId === user.id
        : ctx.member);
    if (!canSee) throw notFound();
    return { row, ctx };
  }

  /** 403 unless a manager or the producer linked to this delivery (anomaly 3: another producer's delivery stays closed). */
  private assertCanChange(user: AuthUser, row: Row, ctx: Context) {
    if (ctx.manager) return;
    if (ctx.producer && row.producerId === user.id) return;
    throw forbidden();
  }

  /** 409 NETWORK_INACTIVE: an inactive network opens no delivery. */
  assertActive(ctx: Context) {
    if (!ctx.network.active)
      throw coded(
        409,
        'The network is inactive',
        'Conflict',
        'NETWORK_INACTIVE',
      );
  }

  /** 403 FIELD_NOT_ALLOWED when a producer names another producer than themselves. */
  private assertOwnProducer(user: AuthUser, producerId?: number | null) {
    if (producerId !== undefined && producerId !== user.id)
      throw coded(
        403,
        'The linked producer cannot be changed',
        'Forbidden',
        'FIELD_NOT_ALLOWED',
      );
  }

  /** 400 unless the account is a current producer of the network (`null` and `undefined` pass). */
  private async checkedProducer<T extends number | null | undefined>(
    networkId: number,
    producerId: T,
  ): Promise<T> {
    if (
      producerId != null &&
      !(await this.prisma.networkMembership.count({
        where: {
          userId: producerId,
          networkId,
          isProducer: true,
          validUntil: null,
        },
      }))
    )
      throw new BadRequestException([
        'producerId must be a producer of this network',
      ]);
    return producerId;
  }

  /** Maps the database errors of a write: delivery gone 404 (`gone`) or changed meanwhile 409, a record it refers to gone (`foreign`, by default the network, 404). */
  private async write<T>(
    work: () => Promise<T>,
    gone = false,
    foreign: () => Error = () => new NotFoundException('Network not found'),
  ): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2025' && gone)
          throw new NotFoundException('Delivery not found');
        if (error.code === 'P2025')
          throw coded(
            409,
            'The delivery changed meanwhile: reload it',
            'Conflict',
            'DELIVERY_STATE',
          );
        if (error.code === 'P2003') throw foreign();
      }
      throw error;
    }
  }

  private log(
    tx: Prisma.TransactionClient,
    action: string,
    user: AuthUser,
    targetId: number,
  ) {
    return tx.journalEntry.create({
      data: { action, authorId: user.id, targetType: 'Delivery', targetId },
    });
  }
}

/** `undefined` leaves the date alone, `null` clears it. */
function toDate(value: string | null | undefined) {
  return value ? new Date(value) : value;
}
