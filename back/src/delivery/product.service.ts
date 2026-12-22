import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DeliveryState, Prisma } from '../../generated/prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { coded } from '../common/coded-error';
import { MinioService } from '../minio/minio.service';
import { PrismaService } from '../prisma/prisma.service';
import { DeliveryService } from './delivery.service';
import type {
  ProductDto,
  ProductImportDto,
  ProductOrderDto,
  ProductRequestDto,
} from './dto/product.dto';
import { normalizeUnit } from './normalize-unit';
import { reduceToQuota } from './purchase-quota';

const select = {
  id: true,
  name: true,
  priceCents: true,
  unit: true,
  packageQuantity: true,
  quota: true,
  quantum: true,
  unitWeight: true,
  description: true,
  imageKey: true,
  position: true,
} as const;

type Row = Prisma.ProductGetPayload<{ select: typeof select }>;

/** The states in which products change (ADR 0008, section 3): A, B and C. */
const EDITABLE: DeliveryState[] = ['PREPARATION', 'OPEN', 'ADMINS']; // the same three are in the SQL of `write`
/** Products of a delivery at most: `order` takes them all in one list. */
const MAX_PRODUCTS = 500;

const fixed = (value: Prisma.Decimal | null) =>
  value === null ? null : value.toFixed(3);

const NOTHING = new Prisma.Decimal(0);

/** `null` and `undefined` pass; a text becomes a Decimal. */
function decimal(value: string): Prisma.Decimal;
function decimal(
  value: string | null | undefined,
): Prisma.Decimal | null | undefined;
function decimal(value: string | null | undefined) {
  return value === undefined || value === null
    ? value
    : new Prisma.Decimal(value);
}

/** The weight (kg, 3 decimals) a unit like « 500g » stands for; none when the unit has no weight or it rounds to 0. */
function weightOfUnit(unit: string): Prisma.Decimal | undefined {
  const kg = normalizeUnit(unit).weightKg;
  const weight = kg === undefined ? undefined : new Prisma.Decimal(kg);
  const rounded = weight?.toDecimalPlaces(3);
  return rounded?.isZero() ? undefined : rounded;
}

/** Products of a delivery (P11, ADR 0008, section 3). The rights are those of the delivery. */
@Injectable()
export class ProductService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly deliveries: DeliveryService,
    private readonly minio: MinioService,
  ) {}

  /** What is ordered of each product: the sum of its purchases. */
  private async bought(
    db: Pick<PrismaService, 'purchase'>,
    ids: number[],
  ): Promise<Map<number, Prisma.Decimal>> {
    const sums = await db.purchase.groupBy({
      by: ['productId'],
      where: { productId: { in: ids } },
      _sum: { quantity: true },
    });
    return new Map(sums.map((r) => [r.productId, r._sum.quantity ?? NOTHING]));
  }

  private toDto = (row: Row, bought: Prisma.Decimal = NOTHING): ProductDto => ({
    id: row.id,
    name: row.name,
    priceCents: row.priceCents,
    unit: row.unit,
    packageQuantity: fixed(row.packageQuantity),
    quota: fixed(row.quota),
    quantum: row.quantum.toFixed(3),
    unitWeight: fixed(row.unitWeight),
    description: row.description,
    imageUrl: row.imageKey ? this.minio.publicUrl(row.imageKey) : null,
    position: row.position,
    remaining:
      row.quota === null
        ? null
        : fixed(Prisma.Decimal.max(row.quota.minus(bought), NOTHING)),
  });

  /** For `GET /delivery/:id`: the products, in their order. The caller already saw the delivery. */
  async list(deliveryId: number): Promise<ProductDto[]> {
    const rows = await this.prisma.product.findMany({
      where: { deliveryId },
      select,
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
    });
    const bought = await this.bought(
      this.prisma,
      rows.map((r) => r.id),
    );
    return rows.map((row) => this.toDto(row, bought.get(row.id)));
  }

  async create(
    user: AuthUser,
    deliveryId: number,
    dto: ProductRequestDto,
  ): Promise<ProductDto> {
    const delivery = await this.deliveries.writable(user, deliveryId);
    this.assertEditable(delivery.state);
    const { name, priceCents, unit } = dto;
    if (name === undefined || priceCents === undefined || unit === undefined)
      throw new BadRequestException(['name, priceCents and unit are required']);
    const data = this.fields(dto);
    return this.write(deliveryId, user, async (tx) => {
      if ((await tx.product.count({ where: { deliveryId } })) >= MAX_PRODUCTS)
        throw new BadRequestException([
          `a delivery has ${MAX_PRODUCTS} products at most`,
        ]);
      const last = await tx.product.aggregate({
        where: { deliveryId },
        _max: { position: true },
      });
      const created = await tx.product.create({
        data: {
          ...data,
          name,
          priceCents,
          unit: data.unit ?? unit,
          // A weight that is sent wins over the one of the unit.
          unitWeight:
            data.unitWeight === undefined
              ? weightOfUnit(unit)
              : data.unitWeight,
          deliveryId,
          position: (last._max.position ?? -1) + 1,
        },
        select,
      });
      return this.toDto(created);
    });
  }

  /**
   * Copies products of other deliveries into this one (G6, P12): same fields, no quota, the image
   * is shared. The caller must manage the network of each source delivery, or be its producer.
   * The copies come after the products already there, in the order asked.
   */
  async import(
    user: AuthUser,
    deliveryId: number,
    dto: ProductImportDto,
  ): Promise<ProductDto[]> {
    const delivery = await this.deliveries.writable(user, deliveryId);
    this.assertEditable(delivery.state);
    const sources = await this.prisma.product.findMany({
      where: { id: { in: dto.productIds } },
      select: { ...select, deliveryId: true },
    });
    if (sources.length !== dto.productIds.length)
      throw new NotFoundException('Product not found');
    for (const id of new Set(sources.map((p) => p.deliveryId)))
      await this.deliveries.writable(user, id).catch((error: unknown) => {
        throw error instanceof NotFoundException
          ? new NotFoundException('Product not found')
          : error;
      });
    return this.write(deliveryId, user, async (tx) => {
      // Lock the sources, then read them: a source deleted or changed meanwhile waits for this transaction, so its image
      // is not removed under the copy (the target delivery is locked by `write`, not the sources). `FOR SHARE` locks do not
      // block each other, and the order by id keeps two imports from waiting on each other.
      await tx.$queryRaw`SELECT id FROM "Product" WHERE id IN (${Prisma.join(dto.productIds)}) ORDER BY id FOR SHARE`;
      const fresh = await tx.product.findMany({
        where: { id: { in: dto.productIds } },
        select,
      });
      if (fresh.length !== dto.productIds.length)
        throw new NotFoundException('Product not found');
      const byId = new Map(fresh.map((p) => [p.id, p]));
      const count = await tx.product.count({ where: { deliveryId } });
      if (count + dto.productIds.length > MAX_PRODUCTS)
        throw new BadRequestException([
          `a delivery has ${MAX_PRODUCTS} products at most`,
        ]);
      const last = await tx.product.aggregate({
        where: { deliveryId },
        _max: { position: true },
      });
      const first = (last._max.position ?? -1) + 1;
      const copies: ProductDto[] = [];
      for (const [i, id] of dto.productIds.entries()) {
        // Every id is in the map: the lengths were compared above.
        const from = byId.get(id)!;
        copies.push(
          this.toDto(
            await tx.product.create({
              data: {
                deliveryId,
                position: first + i,
                name: from.name,
                priceCents: from.priceCents,
                unit: from.unit,
                packageQuantity: from.packageQuantity,
                quantum: from.quantum,
                unitWeight: from.unitWeight,
                description: from.description,
                imageKey: from.imageKey,
              },
              select,
            }),
          ),
        );
      }
      return copies;
    });
  }

  async update(
    user: AuthUser,
    id: number,
    dto: ProductRequestDto,
  ): Promise<ProductDto> {
    const { deliveryId } = await this.writableProduct(user, id);
    const data = this.fields(dto);
    return this.write(deliveryId, user, async (tx) => {
      // Purchases are multiples of the quantum: it does not change under them.
      if (data.quantum !== undefined) {
        const current = await tx.product.findUnique({
          where: { id },
          select: { quantum: true },
        });
        if (
          current &&
          !current.quantum.eq(data.quantum) &&
          (await tx.purchase.count({ where: { productId: id } }))
        )
          throw coded(
            409,
            'The quantum cannot change while the product has purchases',
            'Conflict',
            'PRODUCT_HAS_PURCHASES',
          );
      }
      // A unit that changes brings its own weight (null when it has none); the same unit leaves a weight typed by hand alone. A weight that is sent wins.
      if (dto.unit !== undefined && data.unitWeight === undefined) {
        const current = await tx.product.findUnique({
          where: { id },
          select: { unit: true },
        });
        if (current && current.unit !== data.unit)
          data.unitWeight = weightOfUnit(dto.unit) ?? null;
      }
      const updated = await tx.product.update({
        // `write` locks the delivery and checks its state: a freeze meanwhile makes this a 409.
        where: { id },
        data,
        select,
      });
      if (dto.quota !== undefined && updated.quota !== null)
        await this.reduceToQuota(tx, user, deliveryId, updated.quota, updated);
      return this.toDto(updated, (await this.bought(tx, [id])).get(id));
    });
  }

  /**
   * A quota below the total ordered: the most recent purchases are reduced, then removed (C7, `set_limit` of the
   * current app). Each change is journaled. The delivery row is locked by `write`, as in every purchase write.
   */
  private async reduceToQuota(
    tx: Prisma.TransactionClient,
    user: AuthUser,
    deliveryId: number,
    quota: Prisma.Decimal,
    product: { id: number; quantum: Prisma.Decimal },
  ) {
    const purchases = await tx.purchase.findMany({
      where: { productId: product.id },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      select: { id: true, userId: true, quantity: true },
    });
    for (const c of reduceToQuota(purchases, quota, product.quantum)) {
      if (c.to.isZero()) await tx.purchase.delete({ where: { id: c.id } });
      else
        await tx.purchase.update({
          where: { id: c.id },
          data: { quantity: c.to },
        });
      await tx.journalEntry.create({
        data: {
          action: 'PURCHASE_REDUCED',
          authorId: user.id,
          targetType: 'User',
          targetId: c.userId,
          details: {
            deliveryId,
            productId: product.id,
            from: c.from.toFixed(3),
            to: c.to.toFixed(3),
          },
        },
      });
    }
  }

  async delete(user: AuthUser, id: number): Promise<void> {
    const { deliveryId, imageKey } = await this.writableProduct(user, id);
    await this.write(deliveryId, user, async (tx) => {
      // `write` holds the delivery row: no purchase can be written until this ends.
      if (await tx.purchase.count({ where: { productId: id } }))
        throw coded(
          409,
          'The product has purchases: remove them first',
          'Conflict',
          'PRODUCT_HAS_PURCHASES',
        );
      await tx.product.delete({ where: { id } });
    });
    if (imageKey) await this.removeImage(imageKey);
  }

  /** Sets the display order: every product of the delivery, once. */
  async order(
    user: AuthUser,
    deliveryId: number,
    dto: ProductOrderDto,
  ): Promise<ProductDto[]> {
    const delivery = await this.deliveries.writable(user, deliveryId);
    this.assertEditable(delivery.state);
    await this.write(deliveryId, user, async (tx) => {
      const ids = (
        await tx.product.findMany({
          where: { deliveryId },
          select: { id: true },
        })
      ).map((row) => row.id);
      if (
        ids.length !== dto.productIds.length ||
        !dto.productIds.every((id) => ids.includes(id))
      )
        throw new BadRequestException([
          'productIds must list every product of the delivery once',
        ]);
      for (const [position, id] of dto.productIds.entries())
        await tx.product.update({ where: { id }, data: { position } });
    });
    return this.list(deliveryId);
  }

  /** Replaces the image (T7: the front already cropped and shrank it). The old object stays if a copy shares it. */
  async setImage(
    user: AuthUser,
    id: number,
    file: Express.Multer.File,
  ): Promise<ProductDto> {
    const { deliveryId, imageKey: old } = await this.writableProduct(user, id);
    const imageKey = await this.minio.uploadImage(file);
    let dto: ProductDto;
    try {
      dto = await this.write(deliveryId, user, async (tx) =>
        this.toDto(
          await tx.product.update({
            where: { id },
            data: { imageKey },
            select,
          }),
          (await this.bought(tx, [id])).get(id),
        ),
      );
    } catch (error) {
      await this.removeImage(imageKey);
      throw error;
    }
    // shortcut: two uploads at once read the same old key; one new object can stay orphan (the daily purge removes it after 24 h, ImagePurgeService).
    if (old) await this.removeImage(old);
    return dto;
  }

  /** The product and its delivery, when the caller may change them (404, 403, 409 DELIVERY_STATE). */
  private async writableProduct(user: AuthUser, id: number) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      select: { deliveryId: true, imageKey: true },
    });
    if (!product) throw new NotFoundException('Product not found');
    const delivery = await this.deliveries
      .writable(user, product.deliveryId)
      .catch((error: unknown) => {
        // The delivery's 404 says « Delivery »; this route speaks of the product.
        throw error instanceof NotFoundException
          ? new NotFoundException('Product not found')
          : error;
      });
    this.assertEditable(delivery.state);
    return product;
  }

  private assertEditable(state: DeliveryState) {
    if (!EDITABLE.includes(state))
      throw coded(
        409,
        'The products can no longer be changed',
        'Conflict',
        'DELIVERY_STATE',
      );
  }

  /** The columns a request sets; the unit is normalised. `unitWeight` is only what the request sends: the weight of the unit is added by `create` and `update`. */
  private fields(dto: ProductRequestDto) {
    const normalized =
      dto.unit === undefined ? undefined : normalizeUnit(dto.unit);
    if (normalized && normalized.unit.length > 20)
      throw new BadRequestException([
        'unit must be shorter than or equal to 20 characters',
      ]);
    if (dto.quantum !== undefined && !(Number(dto.quantum) > 0))
      throw new BadRequestException(['quantum must be above 0']);
    return {
      name: dto.name,
      priceCents: dto.priceCents,
      unit: normalized?.unit,
      packageQuantity: decimal(dto.packageQuantity),
      quota: decimal(dto.quota),
      quantum: dto.quantum === undefined ? undefined : decimal(dto.quantum),
      // `null` clears the weight.
      unitWeight: decimal(dto.unitWeight),
      description: dto.description,
    };
  }

  /**
   * One transaction with the journal line. The delivery row is locked first and must still be in
   * state A, B or C (else 409 `DELIVERY_STATE`, also when a freeze comes meanwhile): no write slips
   * into a frozen delivery and two writes on one delivery follow each other. A product gone meanwhile is a 404.
   */
  private async write<T>(
    deliveryId: number,
    user: AuthUser,
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ id: number }[]>`
          SELECT id FROM "Delivery"
          WHERE id = ${deliveryId} AND state::text IN ('PREPARATION', 'OPEN', 'ADMINS')
          FOR UPDATE`;
        if (!locked.length)
          throw coded(
            409,
            'The delivery changed meanwhile: reload it',
            'Conflict',
            'DELIVERY_STATE',
          );
        const result = await work(tx);
        await tx.journalEntry.create({
          data: {
            action: 'PRODUCTS_UPDATED',
            authorId: user.id,
            targetType: 'Delivery',
            targetId: deliveryId,
          },
        });
        return result;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      )
        throw new NotFoundException('Product not found');
      throw error;
    }
  }

  /** Removes the object unless another product or a network still points at it (copies share a key, ADR 0008, section 3). */
  private async removeImage(key: string) {
    // shortcut: a cleanup that fails leaves an orphan object, not an error for the caller (the write is done); the daily purge removes it (ImagePurgeService).
    try {
      const [products, networks, profiles] = await Promise.all([
        this.prisma.product.count({ where: { imageKey: key } }),
        this.prisma.network.count({ where: { imageKey: key } }),
        this.prisma.producerProfile.count({ where: { imageKey: key } }),
      ]);
      if (!products && !networks && !profiles) await this.minio.remove(key);
    } catch {
      // see the shortcut above
    }
  }
}
