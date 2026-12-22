import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { Prisma } from '../../generated/prisma/client';
import { setupApp } from '../app.setup';
import type { AuthRequest, AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { WriteRightsGuard } from '../auth/write-rights.guard';
import { MinioService } from '../minio/minio.service';
import { PrismaService } from '../prisma/prisma.service';
import { DeliveryController } from './delivery.controller';
import { DeliveryService } from './delivery.service';
import { ProductController } from './product.controller';
import { ProductService } from './product.service';

/** Real controllers, services and guards; the account comes from headers. */
describe('Product routes (HTTP, real guards)', () => {
  let app: INestApplication<App>;
  let parity = true;
  let is: { referent: boolean; producer: boolean; member: boolean };
  const prisma = {
    network: { findFirst: jest.fn(), count: jest.fn() },
    delivery: { findUnique: jest.fn() },
    product: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      aggregate: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
    networkMembership: { findMany: jest.fn(), count: jest.fn() },
    commune: { count: jest.fn() },
    producerProfile: { count: jest.fn() },
    journalEntry: { create: jest.fn() },
    purchase: {
      groupBy: jest.fn(),
      count: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  };
  const minio = {
    publicUrl: (key: string) => `/img/${key}`,
    uploadImage: jest.fn(),
    remove: jest.fn(),
  };
  const delivery = {
    id: 5,
    networkId: 2,
    name: 'Janvier 2027',
    state: 'OPEN',
    producerId: 7,
    description: '',
    freezeDate: null,
    distributionDate: null,
    producer: { id: 7, firstName: 'Ana', lastName: 'Roy' },
  };
  const row = {
    id: 11,
    name: 'Pommes',
    priceCents: 250,
    unit: '500g',
    packageQuantity: null,
    quota: new Prisma.Decimal('12'),
    quantum: new Prisma.Decimal('0.5'),
    unitWeight: new Prisma.Decimal('0.5'),
    description: '<p>Bio</p>',
    imageKey: 'a.png',
    position: 0,
  };
  const dto = {
    id: 11,
    name: 'Pommes',
    priceCents: 250,
    unit: '500g',
    packageQuantity: null,
    quota: '12.000',
    quantum: '0.500',
    unitWeight: '0.500',
    description: '<p>Bio</p>',
    imageUrl: '/img/a.png',
    position: 0,
    remaining: '12.000',
  };
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [DeliveryController, ProductController],
      providers: [
        DeliveryService,
        ProductService,
        PermissionService,
        { provide: PrismaService, useValue: prisma },
        { provide: MinioService, useValue: minio },
        { provide: ConfigService, useValue: { get: () => parity } },
        {
          provide: APP_GUARD,
          useValue: {
            canActivate: (context: {
              switchToHttp: () => { getRequest: () => AuthRequest };
            }) => {
              const req = context.switchToHttp().getRequest();
              const role = req.headers['x-role'] as AuthUser['globalRole'];
              if (!role) return false;
              req.user = { id: 7, globalRole: role } as AuthUser;
              return true;
            },
          },
        },
        { provide: APP_GUARD, useClass: WriteRightsGuard },
      ],
    }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
  });
  afterAll(() => app.close());

  beforeEach(() => {
    jest.resetAllMocks();
    parity = true;
    is = { referent: false, producer: false, member: false };
    prisma.$transaction.mockImplementation((work: (tx: unknown) => unknown) =>
      work(prisma),
    );
    prisma.network.findFirst.mockResolvedValue({
      id: 2,
      communeId: 9,
      active: true,
    });
    prisma.networkMembership.findMany.mockImplementation(() =>
      Promise.resolve(
        is.producer
          ? [{ isProducer: true }]
          : is.member
            ? [{ isBuyer: true, isProducer: false }]
            : [],
      ),
    );
    prisma.networkMembership.count.mockImplementation(
      ({ where }: { where: { isReferent?: boolean } }) =>
        Promise.resolve(Number(where.isReferent ? is.referent : 1)),
    );
    prisma.commune.count.mockResolvedValue(0);
    prisma.$queryRaw.mockResolvedValue([{ id: 5 }]);
    prisma.purchase.groupBy.mockResolvedValue([]);
    prisma.purchase.count.mockResolvedValue(0);
    prisma.purchase.findMany.mockResolvedValue([]);
    prisma.delivery.findUnique.mockResolvedValue(delivery);
    prisma.product.findUnique.mockResolvedValue({
      deliveryId: 5,
      imageKey: 'a.png',
      unit: '500g',
    });
    prisma.product.findMany.mockResolvedValue([row]);
    prisma.product.aggregate.mockResolvedValue({ _max: { position: 3 } });
    prisma.product.create.mockResolvedValue(row);
    prisma.product.update.mockResolvedValue(row);
    prisma.product.count.mockResolvedValue(0);
    prisma.network.count.mockResolvedValue(0);
    prisma.producerProfile.count.mockResolvedValue(0);
    minio.uploadImage.mockResolvedValue('new.png');
    minio.remove.mockResolvedValue(undefined);
  });

  const call = (
    method: 'get' | 'post' | 'put' | 'delete',
    path: string,
    role = 'NONE',
    payload?: object,
  ) =>
    request(app.getHttpServer())
      [method](path)
      .set('x-role', role)
      .set('Origin', 'http://localhost')
      .send(payload);
  const journal = () =>
    expect(prisma.journalEntry.create).toHaveBeenCalledWith({
      data: {
        action: 'PRODUCTS_UPDATED',
        authorId: 7,
        targetType: 'Delivery',
        targetId: 5,
      },
    });
  const body = { name: 'Pommes', priceCents: 250, unit: '0,5 kg' };

  it('gives the products, in their order, with the delivery (decimals as text)', async () => {
    is.member = true;
    const res = await call('get', '/delivery/5').expect(200);
    expect(res.body).toMatchObject({ id: 5, products: [dto] });
    expect(prisma.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { deliveryId: 5 },
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
      }),
    );
  });

  it('is hidden like an unknown route while the parity flag is off', async () => {
    parity = false;
    await call('post', '/delivery/5/product', 'NATIONAL_ADMIN', body).expect(
      404,
    );
  });

  describe('create', () => {
    it('adds the product at the end, normalises the unit, and journals it', async () => {
      is.referent = true;
      const res = await call('post', '/delivery/5/product', 'NONE', {
        ...body,
        quota: '12',
        quantum: '0,5',
        description: '<p>Bio</p><script>x</script>',
      }).expect(201);
      expect(res.body).toEqual(dto);
      expect(prisma.product.create).toHaveBeenCalledWith({
        data: {
          deliveryId: 5,
          name: 'Pommes',
          priceCents: 250,
          unit: '500g',
          // « 0,5 kg » gives the weight; nothing else is set.
          unitWeight: new Prisma.Decimal(0.5),
          quota: new Prisma.Decimal('12'),
          quantum: new Prisma.Decimal('0.5'),
          packageQuantity: undefined,
          description: '<p>Bio</p>',
          position: 4,
        },
        select: expect.any(Object) as unknown,
      });
      journal();
    });

    it('lets a weight that is sent win over the one of the unit', async () => {
      is.referent = true;
      await call('post', '/delivery/5/product', 'NONE', {
        ...body,
        unitWeight: '0.45',
      }).expect(201);
      expect(prisma.product.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            unitWeight: new Prisma.Decimal('0.45'),
          }) as unknown,
        }),
      );
    });

    it('keeps a weight of null, even when the unit has one', async () => {
      is.referent = true;
      await call('post', '/delivery/5/product', 'NONE', {
        ...body,
        unitWeight: null,
      }).expect(201);
      expect(prisma.product.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ unitWeight: null }) as unknown,
        }),
      );
    });

    it('lets the linked producer add a product, and refuses another account', async () => {
      is.producer = true;
      await call('post', '/delivery/5/product', 'NONE', body).expect(201);
      prisma.delivery.findUnique.mockResolvedValue({
        ...delivery,
        producerId: 99,
      });
      await call('post', '/delivery/5/product', 'NONE', body).expect(403);
      is.producer = false;
      is.member = true;
      await call('post', '/delivery/5/product', 'NONE', body).expect(403);
      is.member = false;
      await call('post', '/delivery/5/product', 'NONE', body).expect(404);
      expect(prisma.product.create).toHaveBeenCalledTimes(1);
    });

    it('answers 409 DELIVERY_STATE once the delivery is frozen or finished', async () => {
      is.referent = true;
      for (const state of ['FROZEN', 'TERMINATED']) {
        prisma.delivery.findUnique.mockResolvedValue({ ...delivery, state });
        const res = await call(
          'post',
          '/delivery/5/product',
          'NONE',
          body,
        ).expect(409);
        expect(res.body).toMatchObject({ code: 'DELIVERY_STATE' });
      }
      expect(prisma.product.create).not.toHaveBeenCalled();
    });

    it('refuses a 501st product', async () => {
      is.referent = true;
      prisma.product.count.mockResolvedValue(500);
      await call('post', '/delivery/5/product', 'NONE', body).expect(400);
      expect(prisma.product.create).not.toHaveBeenCalled();
    });

    it('checks the fields', async () => {
      is.referent = true;
      const bad = [
        {},
        { ...body, name: '' },
        { ...body, priceCents: -1 },
        { ...body, priceCents: 2.5 },
        { ...body, unit: 'x'.repeat(41) },
        { ...body, unit: 'une unité très très longue' },
        { ...body, quantum: '0' },
        { ...body, quantum: null },
        { ...body, quota: '1.2345' },
        { ...body, quota: '12345678' },
        { ...body, quota: 'beaucoup' },
        { ...body, stock: 3 },
      ];
      for (const payload of bad)
        await call('post', '/delivery/5/product', 'NONE', payload).expect(400);
      expect(prisma.product.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('changes the fields sent, clears a facultative one with null, and leaves the state check to the lock', async () => {
      is.referent = true;
      await call('put', '/product/11', 'NONE', {
        name: 'Poires',
        quota: null,
        unit: 'kilo',
      }).expect(200);
      expect(prisma.product.update).toHaveBeenCalledWith({
        where: { id: 11 },
        data: expect.objectContaining({
          name: 'Poires',
          quota: null,
          unit: 'kg',
          quantum: undefined,
        }) as unknown,
        select: expect.any(Object) as unknown,
      });
      journal();
    });

    it('subtracts what is ordered from the quota', async () => {
      is.referent = true;
      prisma.purchase.groupBy.mockResolvedValue([
        { productId: 11, _sum: { quantity: new Prisma.Decimal('4.5') } },
      ]);
      const res = await call('put', '/product/11', 'NONE', {
        name: 'Poires',
      }).expect(200);
      expect((res.body as { remaining: string }).remaining).toBe('7.500');
    });

    it('reduces the most recent purchases when the quota goes below the total, and journals each change (C7)', async () => {
      is.referent = true;
      prisma.product.update.mockResolvedValue({
        ...row,
        quota: new Prisma.Decimal('3'),
        quantum: new Prisma.Decimal('1'),
      });
      // Newest first: 2 + 2 + 2 ordered, quota 3.
      prisma.purchase.findMany.mockResolvedValue([
        { id: 3, userId: 30, quantity: new Prisma.Decimal('2') },
        { id: 2, userId: 20, quantity: new Prisma.Decimal('2') },
        { id: 1, userId: 10, quantity: new Prisma.Decimal('2') },
      ]);
      await call('put', '/product/11', 'NONE', { quota: 3 }).expect(200);
      expect(prisma.purchase.delete).toHaveBeenCalledWith({ where: { id: 3 } });
      expect(prisma.purchase.update).toHaveBeenCalledWith({
        where: { id: 2 },
        data: { quantity: new Prisma.Decimal('1') },
      });
      expect(prisma.purchase.delete).toHaveBeenCalledTimes(1);
      expect(prisma.purchase.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        }),
      );
      expect(prisma.journalEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          targetId: 20,
          details: {
            deliveryId: 5,
            productId: 11,
            from: '2.000',
            to: '1.000',
          },
        }) as unknown,
      });
      expect(prisma.journalEntry.create).toHaveBeenCalledWith({
        data: {
          action: 'PURCHASE_REDUCED',
          authorId: 7,
          targetType: 'User',
          targetId: 30,
          details: {
            deliveryId: 5,
            productId: 11,
            from: '2.000',
            to: '0.000',
          },
        },
      });
    });

    it('keeps the quantum while the product has purchases, and lets it change without', async () => {
      is.referent = true;
      prisma.product.findUnique.mockResolvedValue({
        deliveryId: 5,
        imageKey: 'a.png',
        unit: '500g',
        quantum: new Prisma.Decimal('0.5'),
      });
      // The same value again (the screen sends the whole form): no check.
      prisma.purchase.count.mockResolvedValue(2);
      await call('put', '/product/11', 'NONE', { quantum: '0,5' }).expect(200);
      const res = await call('put', '/product/11', 'NONE', {
        quantum: 1,
      }).expect(409);
      expect((res.body as { code: string }).code).toBe('PRODUCT_HAS_PURCHASES');
      prisma.purchase.count.mockResolvedValue(0);
      await call('put', '/product/11', 'NONE', { quantum: 1 }).expect(200);
    });

    it('leaves the purchases alone when the quota is not in the request', async () => {
      is.referent = true;
      await call('put', '/product/11', 'NONE', { name: 'Poires' }).expect(200);
      expect(prisma.purchase.findMany).not.toHaveBeenCalled();
    });

    it('answers 404 for an unknown product, 403 for a stranger, 409 once frozen or changed meanwhile', async () => {
      is.referent = true;
      prisma.product.findUnique.mockResolvedValue(null);
      await call('put', '/product/11', 'NONE', {}).expect(404);
      prisma.product.findUnique.mockResolvedValue({
        deliveryId: 5,
        imageKey: null,
      });
      prisma.delivery.findUnique.mockResolvedValue({
        ...delivery,
        state: 'FROZEN',
      });
      await call('put', '/product/11', 'NONE', {}).expect(409);
      prisma.delivery.findUnique.mockResolvedValue(delivery);
      prisma.product.update.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('gone', {
          code: 'P2025',
          clientVersion: 'test',
        }),
      );
      // The product was deleted meanwhile.
      await call('put', '/product/11', 'NONE', {}).expect(404);
      prisma.product.update.mockResolvedValue(row);
      // The delivery froze (or went) between the check and the write: the lock finds nothing.
      prisma.$queryRaw.mockResolvedValue([]);
      const res = await call('put', '/product/11', 'NONE', {}).expect(409);
      expect(res.body).toMatchObject({ code: 'DELIVERY_STATE' });
      await call('post', '/delivery/5/product', 'NONE', body).expect(409);
      await call('delete', '/product/11', 'NONE').expect(409);
      await call('post', '/delivery/5/product/order', 'NONE', {
        productIds: [],
      }).expect(409);
      expect(prisma.product.create).not.toHaveBeenCalled();
      expect(prisma.product.delete).not.toHaveBeenCalled();
      expect(prisma.journalEntry.create).not.toHaveBeenCalled();
      is.referent = false;
      is.member = true;
      await call('put', '/product/11', 'NONE', {}).expect(403);
    });

    it('gives the weight of the new unit when the unit changes, and none when it has none', async () => {
      is.referent = true;
      await call('put', '/product/11', 'NONE', { unit: '0,25 kg' }).expect(200);
      await call('put', '/product/11', 'NONE', { unit: 'pièce' }).expect(200);
      const data = (n: number) =>
        (
          prisma.product.update.mock.calls as {
            0: { data: { unit: string; unitWeight?: Prisma.Decimal | null } };
          }[]
        )[n]?.[0].data;
      expect(data(0)).toMatchObject({
        unit: '250g',
        unitWeight: new Prisma.Decimal(0.25),
      });
      // The old weight (0,5 kg) is wrong for a piece: cleared.
      expect(data(1)).toMatchObject({ unit: 'pièce', unitWeight: null });
    });

    it('leaves a weight typed by hand alone when the unit stays the same', async () => {
      is.referent = true;
      await call('put', '/product/11', 'NONE', { unit: '0,5 kg' }).expect(200);
      expect(prisma.product.update).toHaveBeenCalledTimes(1);
      const [call0] = prisma.product.update.mock.calls as {
        0: { data: Record<string, unknown> };
      }[];
      expect(call0?.[0].data).toMatchObject({ unit: '500g' });
      expect(call0?.[0].data).not.toHaveProperty(
        'unitWeight',
        expect.anything(),
      );
    });

    it('clears the weight with null, even when the unit is sent', async () => {
      is.referent = true;
      await call('put', '/product/11', 'NONE', {
        unit: '0,5 kg',
        unitWeight: null,
      }).expect(200);
      expect(prisma.product.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            unit: '500g',
            unitWeight: null,
          }) as unknown,
        }),
      );
    });

    it('refuses a quantum of 0', async () => {
      is.referent = true;
      await call('put', '/product/11', 'NONE', { quantum: '0.000' }).expect(
        400,
      );
    });
  });

  describe('delete', () => {
    it('deletes, journals, and removes the image when nothing else uses it', async () => {
      is.referent = true;
      // No session: the global guard refuses before the service.
      await request(app.getHttpServer())
        .delete('/product/11')
        .set('Origin', 'http://localhost')
        .expect(403);
      expect(prisma.product.delete).not.toHaveBeenCalled();
      await call('delete', '/product/11', 'NONE').expect(204);
      expect(prisma.product.delete).toHaveBeenCalledWith({
        where: { id: 11 },
      });
      journal();
      expect(minio.remove).toHaveBeenCalledWith('a.png');
    });

    it('refuses a product that has purchases (409 PRODUCT_HAS_PURCHASES)', async () => {
      is.referent = true;
      prisma.purchase.count.mockResolvedValue(2);
      const res = await call('delete', '/product/11', 'NONE').expect(409);
      expect((res.body as { code: string }).code).toBe('PRODUCT_HAS_PURCHASES');
      expect(prisma.product.delete).not.toHaveBeenCalled();
      expect(minio.remove).not.toHaveBeenCalled();
    });

    it('keeps the image a copy or a network still uses', async () => {
      is.referent = true;
      prisma.product.count.mockResolvedValue(1);
      await call('delete', '/product/11', 'NONE').expect(204);
      prisma.product.count.mockResolvedValue(0);
      prisma.network.count.mockResolvedValue(1);
      await call('delete', '/product/11', 'NONE').expect(204);
      expect(minio.remove).not.toHaveBeenCalled();
    });
  });

  describe('import (P12, G6)', () => {
    const source = (id: number) => ({
      ...row,
      id,
      deliveryId: 8,
      name: `Produit ${id}`,
      quota: new Prisma.Decimal('9'),
    });

    it('copies the products asked, in that order, after the others, without quota', async () => {
      is.referent = true;
      prisma.product.findMany.mockResolvedValue([source(21), source(22)]);
      prisma.product.count.mockResolvedValue(3);
      const res = await call('post', '/delivery/5/product/import', 'NONE', {
        productIds: [22, 21],
      }).expect(201);
      expect(res.body).toHaveLength(2);
      const created = (
        prisma.product.create.mock.calls as [
          { data: Record<string, unknown> },
        ][]
      ).map(([call]) => call.data);
      expect(created.map((d) => [d.name, d.position])).toEqual([
        ['Produit 22', 4],
        ['Produit 21', 5],
      ]);
      // The image is shared, the quota is left behind.
      expect(created[0]).toMatchObject({ imageKey: 'a.png', deliveryId: 5 });
      expect(created[0]).not.toHaveProperty('quota');
      journal();
    });

    it('locks the sources before it reads them, and copies nothing of a source deleted meanwhile', async () => {
      is.referent = true;
      // Read for the rights: both there. Read again under the lock: one gone.
      prisma.product.findMany
        .mockResolvedValueOnce([source(21), source(22)])
        .mockResolvedValueOnce([source(21)]);
      await call('post', '/delivery/5/product/import', 'NONE', {
        productIds: [21, 22],
      }).expect(404);
      // The write lock of the target, then the share lock of the sources.
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
      expect(prisma.product.create).not.toHaveBeenCalled();
    });

    it('takes a delivery up to 500 products', async () => {
      is.referent = true;
      prisma.product.findMany.mockResolvedValue([source(21), source(22)]);
      prisma.product.count.mockResolvedValue(498);
      await call('post', '/delivery/5/product/import', 'NONE', {
        productIds: [21, 22],
      }).expect(201);
    });

    it('answers 404 for an unknown product, and 400 when a delivery would hold too many', async () => {
      is.referent = true;
      prisma.product.findMany.mockResolvedValue([source(21)]);
      await call('post', '/delivery/5/product/import', 'NONE', {
        productIds: [21, 22],
      }).expect(404);
      prisma.product.findMany.mockResolvedValue([source(21), source(22)]);
      prisma.product.count.mockResolvedValue(499);
      await call('post', '/delivery/5/product/import', 'NONE', {
        productIds: [21, 22],
      }).expect(400);
      expect(prisma.product.create).not.toHaveBeenCalled();
    });

    it('refuses the products of a delivery the caller neither manages nor owns, and of a hidden one', async () => {
      is.producer = true;
      prisma.product.findMany.mockResolvedValue([source(21)]);
      // The target is theirs; the source delivery belongs to another producer.
      prisma.delivery.findUnique
        .mockResolvedValueOnce(delivery)
        .mockResolvedValueOnce({ ...delivery, producerId: 99 });
      await call('post', '/delivery/5/product/import', 'NONE', {
        productIds: [21],
      }).expect(403);
      prisma.delivery.findUnique
        .mockResolvedValueOnce(delivery)
        .mockResolvedValueOnce(null);
      await call('post', '/delivery/5/product/import', 'NONE', {
        productIds: [21],
      }).expect(404);
      expect(prisma.product.create).not.toHaveBeenCalled();
    });

    it('refuses a frozen delivery, a duplicate id and an empty body', async () => {
      is.referent = true;
      prisma.delivery.findUnique.mockResolvedValue({
        ...delivery,
        state: 'FROZEN',
      });
      await call('post', '/delivery/5/product/import', 'NONE', {
        productIds: [21],
      }).expect(409);
      prisma.delivery.findUnique.mockResolvedValue(delivery);
      await call('post', '/delivery/5/product/import', 'NONE', {
        productIds: [21, 21],
      }).expect(400);
      await call('post', '/delivery/5/product/import', 'NONE', {}).expect(400);
      await call('post', '/delivery/5/product/import', 'NONE', {
        productIds: [],
      }).expect(400);
    });
  });

  describe('order', () => {
    it('sets the position of every product, and answers the list', async () => {
      is.referent = true;
      prisma.product.findMany.mockImplementation(
        ({ select: wanted }: { select: { id?: boolean } }) =>
          Promise.resolve(
            wanted.id && Object.keys(wanted).length === 1
              ? [{ id: 11 }, { id: 12 }]
              : [row],
          ),
      );
      const res = await call('post', '/delivery/5/product/order', 'NONE', {
        productIds: [12, 11],
      }).expect(200);
      expect(res.body).toEqual([dto]);
      expect(prisma.product.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { position: 0 } }),
      );
      expect(prisma.product.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: 11 }) as unknown,
          data: { position: 1 },
        }),
      );
      journal();
    });

    it('refuses a list that is not the products of the delivery, once each', async () => {
      is.referent = true;
      prisma.product.findMany.mockResolvedValue([{ id: 11 }, { id: 12 }]);
      for (const productIds of [[11], [11, 13], [11, 11], [], ['a']])
        await call('post', '/delivery/5/product/order', 'NONE', {
          productIds,
        }).expect(400);
      expect(prisma.product.update).not.toHaveBeenCalled();
    });
  });

  describe('image', () => {
    it('stores the new image, then removes the old one', async () => {
      is.referent = true;
      const res = await request(app.getHttpServer())
        .post('/product/11/image')
        .set('x-role', 'NONE')
        .set('Origin', 'http://localhost')
        .attach('image', png, { filename: 'a.png', contentType: 'image/png' })
        .expect(200);
      expect(res.body).toEqual(dto);
      expect(prisma.product.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { imageKey: 'new.png' } }),
      );
      expect(minio.remove).toHaveBeenCalledWith('a.png');
    });

    it('removes the new object again when the write fails, and refuses what is not an image', async () => {
      is.referent = true;
      prisma.product.update.mockRejectedValue(new Error('down'));
      await request(app.getHttpServer())
        .post('/product/11/image')
        .set('x-role', 'NONE')
        .set('Origin', 'http://localhost')
        .attach('image', png, { filename: 'a.png', contentType: 'image/png' })
        .expect(500);
      expect(minio.remove).toHaveBeenCalledWith('new.png');
      minio.uploadImage.mockClear();
      await request(app.getHttpServer())
        .post('/product/11/image')
        .set('x-role', 'NONE')
        .set('Origin', 'http://localhost')
        .attach('image', Buffer.from('not an image'), { filename: 'a.png' })
        .expect(400);
      expect(minio.uploadImage).not.toHaveBeenCalled();
    });
  });
});
