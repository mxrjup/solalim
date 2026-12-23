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
import { DeliveryService } from './delivery.service';
import { ProductService } from './product.service';
import { PurchaseController } from './purchase.controller';
import { PurchaseCrosstabController } from './purchase-crosstab.controller';
import { PurchaseService } from './purchase.service';

const d = (value: string) => new Prisma.Decimal(value);

/** Real controller, services and guards; the account comes from headers (id 7). */
describe('Purchase routes (HTTP, real guards)', () => {
  let app: INestApplication<App>;
  let parity = true;
  let is: {
    referent: boolean;
    memberships: object[];
    /** The delivery lock finds the row only in these states. */
    lockable: boolean;
    active: boolean;
  };
  const prisma = {
    network: { findFirst: jest.fn(), count: jest.fn() },
    delivery: { findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn() },
    product: { findMany: jest.fn() },
    purchase: {
      findMany: jest.fn(),
      groupBy: jest.fn(),
      upsert: jest.fn(),
      delete: jest.fn(),
    },
    networkMembership: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
    },
    commune: { count: jest.fn() },
    journalEntry: { create: jest.fn() },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  };
  const delivery = {
    id: 5,
    networkId: 2,
    name: 'Janvier 2027',
    state: 'OPEN',
    producerId: 9,
    description: '',
    freezeDate: null,
    distributionDate: null,
    producer: { id: 9, firstName: 'Ana', lastName: 'Roy' },
  };
  // 1: quota 5, quantum 1. 2: no quota, quantum 0.5.
  const locked = [
    { id: 1, quota: d('5'), quantum: d('1') },
    { id: 2, quota: null, quantum: d('0.5') },
  ];
  const buyer = { isBuyer: true, isProducer: false, isRegulator: false };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [PurchaseController, PurchaseCrosstabController],
      providers: [
        DeliveryService,
        ProductService,
        PurchaseService,
        PermissionService,
        { provide: PrismaService, useValue: prisma },
        { provide: MinioService, useValue: { publicUrl: (k: string) => k } },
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
              const admin = req.headers['x-impersonated-by'];
              req.user = {
                id: 7,
                globalRole: role,
                ...(admin ? { impersonatedBy: { id: Number(admin) } } : {}),
              } as AuthUser;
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
    is = {
      referent: false,
      memberships: [buyer],
      lockable: true,
      active: true,
    };
    prisma.$transaction.mockImplementation((work: (tx: unknown) => unknown) =>
      work(prisma),
    );
    prisma.network.findFirst.mockImplementation(() =>
      Promise.resolve({ id: 2, communeId: 9, active: is.active }),
    );
    prisma.networkMembership.findMany.mockImplementation(() =>
      Promise.resolve(is.memberships),
    );
    prisma.networkMembership.count.mockImplementation(
      ({ where }: { where: { isReferent?: boolean } }) =>
        Promise.resolve(Number(where.isReferent ? is.referent : 1)),
    );
    prisma.commune.count.mockResolvedValue(0);
    prisma.delivery.findUnique.mockResolvedValue(delivery);
    // The delivery lock (state check) and the product lock (rows with quota and quantum).
    prisma.$queryRaw.mockImplementation(
      (strings: TemplateStringsArray, ...values: unknown[]) => {
        if (strings.join('').includes('"Delivery"'))
          return Promise.resolve(is.lockable ? [{ id: 5 }] : []);
        // The product lock: only the asked products that are in this delivery.
        const asked = (values[0] as { values: number[] }).values;
        return Promise.resolve(locked.filter((p) => asked.includes(p.id)));
      },
    );
    prisma.purchase.findMany.mockResolvedValue([]);
    prisma.purchase.groupBy.mockResolvedValue([]);
    prisma.purchase.upsert.mockResolvedValue({});
    prisma.purchase.delete.mockResolvedValue({});
    prisma.product.findMany.mockResolvedValue([]);
  });

  const call = (
    method: 'get' | 'put',
    path: string,
    role = 'NONE',
    payload?: object,
  ) =>
    request(app.getHttpServer())
      [method](path)
      .set('x-role', role)
      .set('Origin', 'http://localhost')
      .send(payload);
  const body = (res: { body: unknown }) => res.body as Record<string, unknown>;
  const order = (...items: [number, string][]) => ({
    items: items.map(([productId, quantity]) => ({ productId, quantity })),
  });

  it('is hidden like an unknown route while the parity flag is off', async () => {
    parity = false;
    await call('get', '/delivery/5/purchase/me').expect(404);
    await call('put', '/delivery/5/purchase/me', 'NONE', order()).expect(404);
  });

  describe('GET /delivery/:id/purchase/me (C8)', () => {
    it('gives what the caller ordered, as text', async () => {
      prisma.purchase.findMany.mockResolvedValue([
        { productId: 1, quantity: d('2.5') },
      ]);
      const res = await call('get', '/delivery/5/purchase/me').expect(200);
      expect(res.body).toEqual([
        { productId: 1, quantity: '2.500', adjusted: false },
      ]);
      expect(prisma.purchase.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 7, product: { deliveryId: 5 } },
        }),
      );
    });

    it('answers 404 for a delivery in preparation that is not the caller’s', async () => {
      prisma.delivery.findUnique.mockResolvedValue({
        ...delivery,
        state: 'PREPARATION',
      });
      await call('get', '/delivery/5/purchase/me').expect(404);
    });
  });

  describe('PUT /delivery/:id/purchase/me (C6, C7)', () => {
    /** Nothing ordered before the write, then this after it. */
    const after = (quantity: string, productId = 1) =>
      prisma.purchase.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValue([{ productId, quantity: d(quantity) }]);

    it('writes the wanted quantities, locks the delivery then the products, and journals', async () => {
      after('3');
      const res = await call(
        'put',
        '/delivery/5/purchase/me',
        'NONE',
        order([1, '3'], [2, '1,5']),
      ).expect(200);
      expect(res.body).toEqual([
        { productId: 1, quantity: '3.000', adjusted: false },
      ]);
      expect(prisma.purchase.upsert).toHaveBeenCalledTimes(2);
      expect(prisma.purchase.upsert).toHaveBeenCalledWith({
        where: { productId_userId: { productId: 2, userId: 7 } },
        create: { productId: 2, userId: 7, quantity: d('1.5') },
        update: { quantity: d('1.5') },
      });
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
      expect(prisma.journalEntry.create).toHaveBeenCalledWith({
        data: {
          action: 'PURCHASES_UPDATED',
          authorId: 7,
          targetType: 'User',
          targetId: 7,
          details: {
            deliveryId: 5,
            onBehalf: false,
            changes: [
              { productId: 1, from: '0.000', to: '3.000' },
              { productId: 2, from: '0.000', to: '1.500' },
            ],
          },
        },
      });
    });

    it('reduces a demand to what the quota leaves, rounded to the quantum, and says so (C7)', async () => {
      // Others ordered 3 of 5: room 2.
      prisma.purchase.groupBy.mockResolvedValue([
        { productId: 1, _sum: { quantity: d('3') } },
      ]);
      after('2');
      const res = await call(
        'put',
        '/delivery/5/purchase/me',
        'NONE',
        order([1, '4']),
      ).expect(200);
      expect(res.body).toEqual([
        { productId: 1, quantity: '2.000', adjusted: true },
      ]);
      expect(prisma.purchase.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({ quantity: d('2') }) as unknown,
        }),
      );
    });

    it('removes the purchase when nothing is left, and still reports it as adjusted', async () => {
      prisma.purchase.groupBy.mockResolvedValue([
        { productId: 1, _sum: { quantity: d('5') } },
      ]);
      prisma.purchase.findMany
        .mockResolvedValueOnce([{ productId: 1, quantity: d('1') }])
        .mockResolvedValue([]);
      const res = await call(
        'put',
        '/delivery/5/purchase/me',
        'NONE',
        order([1, '2']),
      ).expect(200);
      expect(res.body).toEqual([
        { productId: 1, quantity: '0.000', adjusted: true },
      ]);
      expect(prisma.purchase.delete).toHaveBeenCalledWith({
        where: { productId_userId: { productId: 1, userId: 7 } },
      });
    });

    it('removes a purchase with a quantity of 0, and writes nothing when nothing changes', async () => {
      prisma.purchase.findMany.mockResolvedValueOnce([
        { productId: 1, quantity: d('2') },
      ]);
      await call(
        'put',
        '/delivery/5/purchase/me',
        'NONE',
        order([1, '0']),
      ).expect(200);
      expect(prisma.purchase.delete).toHaveBeenCalledTimes(1);
      expect(prisma.journalEntry.create).toHaveBeenCalledTimes(1);
      prisma.journalEntry.create.mockClear();
      prisma.purchase.delete.mockClear();
      // The same quantity again, and 0 for a product with no purchase: no write, no journal.
      prisma.purchase.findMany.mockResolvedValueOnce([
        { productId: 1, quantity: d('2') },
      ]);
      await call(
        'put',
        '/delivery/5/purchase/me',
        'NONE',
        order([1, '2'], [2, '0']),
      ).expect(200);
      expect(prisma.purchase.upsert).not.toHaveBeenCalled();
      expect(prisma.purchase.delete).not.toHaveBeenCalled();
      expect(prisma.journalEntry.create).not.toHaveBeenCalled();
    });

    it('answers 400 for a quantity that is no multiple of the quantum, a foreign product, a double and a bad text', async () => {
      const text = async (payload: object) =>
        JSON.stringify(
          body(
            await call(
              'put',
              '/delivery/5/purchase/me',
              'NONE',
              payload,
            ).expect(400),
          ),
        );
      expect(await text(order([2, '0.3']))).toContain(
        'quantity must be a multiple of the quantum',
      );
      expect(await text(order([1, '1'], [99, '1']))).toContain(
        'productId must be a product of this delivery',
      );
      expect(await text(order([1, '1'], [1, '2']))).toContain(
        'each product once',
      );
      expect(await text(order([1, 'abc']))).toContain('quantity');
      expect(await text({ items: [], extra: 1 })).toContain('should not exist');
      // A null line is a 400, not a crash.
      await call('put', '/delivery/5/purchase/me', 'NONE', {
        items: [null],
      }).expect(400);
      expect(prisma.purchase.upsert).not.toHaveBeenCalled();
    });

    it('answers 403 to someone who is no buyer of the network, whatever else they are', async () => {
      is.memberships = [
        { isBuyer: false, isProducer: true, isRegulator: false },
      ];
      await call(
        'put',
        '/delivery/5/purchase/me',
        'NONE',
        order([1, '1']),
      ).expect(403);
      is.referent = true;
      await call(
        'put',
        '/delivery/5/purchase/me',
        'NONE',
        order([1, '1']),
      ).expect(403);
      expect(prisma.purchase.upsert).not.toHaveBeenCalled();
    });

    it('answers 409 DELIVERY_STATE outside state B or when a freeze comes meanwhile, 409 NETWORK_INACTIVE for an inactive network', async () => {
      is.lockable = false;
      const res = await call(
        'put',
        '/delivery/5/purchase/me',
        'NONE',
        order([1, '1']),
      ).expect(409);
      expect(body(res).code).toBe('DELIVERY_STATE');
      // The lock only accepts state B for a buyer.
      expect(JSON.stringify(prisma.$queryRaw.mock.calls[0])).toContain('OPEN');
      is.lockable = true;
      is.active = false;
      const inactive = await call(
        'put',
        '/delivery/5/purchase/me',
        'NONE',
        order([1, '1']),
      ).expect(409);
      expect(body(inactive).code).toBe('NETWORK_INACTIVE');
    });

    it('answers 403 without a session and 404 for a delivery that does not exist', async () => {
      await request(app.getHttpServer())
        .put('/delivery/5/purchase/me')
        .set('Origin', 'http://localhost')
        .send(order())
        .expect(403);
      prisma.delivery.findUnique.mockResolvedValue(null);
      await call('put', '/delivery/5/purchase/me', 'NONE', order()).expect(404);
    });
  });

  describe('PUT /delivery/:id/purchase/:userId (G9)', () => {
    const member = (subgroupId: number | null) =>
      prisma.networkMembership.findFirst.mockResolvedValue({ subgroupId });

    it('lets a manager write the purchases of a buyer, in state A, B or C, and journals it as made for them', async () => {
      is.referent = true;
      member(null);
      await call(
        'put',
        '/delivery/5/purchase/20',
        'NONE',
        order([1, '2']),
      ).expect(200);
      expect(prisma.purchase.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { productId_userId: { productId: 1, userId: 20 } },
        }),
      );
      expect(JSON.stringify(prisma.$queryRaw.mock.calls[0])).toContain(
        'PREPARATION',
      );
      expect(prisma.journalEntry.create).toHaveBeenCalledWith({
        data: {
          action: 'PURCHASES_UPDATED',
          authorId: 7,
          targetType: 'User',
          targetId: 20,
          details: {
            deliveryId: 5,
            onBehalf: true,
            changes: [{ productId: 1, from: '0.000', to: '2.000' }],
          },
        },
      });
      expect(prisma.networkMembership.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId: 20,
            isBuyer: true,
          }) as unknown,
        }),
      );
    });

    it('applies the quota to a purchase written for someone else', async () => {
      is.referent = true;
      member(null);
      prisma.purchase.groupBy.mockResolvedValue([
        { productId: 1, _sum: { quantity: d('4') } },
      ]);
      // Nothing ordered by the buyer before; 1 after the write.
      prisma.purchase.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValue([{ productId: 1, quantity: d('1') }]);
      const res = await call(
        'put',
        '/delivery/5/purchase/20',
        'NONE',
        order([1, '3']),
      ).expect(200);
      expect(res.body).toEqual([
        { productId: 1, quantity: '1.000', adjusted: true },
      ]);
      // The room is the quota minus the purchases of the OTHERS, not the buyer's own.
      expect(prisma.purchase.groupBy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { productId: { in: [1] }, userId: { not: 20 } },
        }),
      );
      expect(prisma.purchase.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: { productId: 1, userId: 20, quantity: d('1') },
        }),
      );
    });

    it('lets the linked producer write, and the regulator of the subgroup of the buyer', async () => {
      is.memberships = [
        { isBuyer: true, isProducer: true, isRegulator: false },
      ];
      prisma.delivery.findUnique.mockResolvedValue({
        ...delivery,
        producerId: 7,
      });
      member(4);
      await call(
        'put',
        '/delivery/5/purchase/20',
        'NONE',
        order([1, '1']),
      ).expect(200);
      is.memberships = [
        { isBuyer: true, isProducer: false, isRegulator: true, subgroupId: 4 },
      ];
      await call(
        'put',
        '/delivery/5/purchase/20',
        'NONE',
        order([1, '1']),
      ).expect(200);
    });

    it('answers 404 to a regulator for a buyer of another subgroup or with none', async () => {
      is.memberships = [
        { isBuyer: true, isProducer: false, isRegulator: true, subgroupId: 4 },
      ];
      member(5);
      await call(
        'put',
        '/delivery/5/purchase/20',
        'NONE',
        order([1, '1']),
      ).expect(404);
      member(null);
      await call(
        'put',
        '/delivery/5/purchase/20',
        'NONE',
        order([1, '1']),
      ).expect(404);
      expect(prisma.purchase.upsert).not.toHaveBeenCalled();
    });

    it('lets a manager or the linked producer remove the purchases of someone who left, and nothing else for them', async () => {
      is.referent = true;
      prisma.networkMembership.findFirst.mockResolvedValue(null);
      prisma.purchase.findMany.mockResolvedValueOnce([
        { productId: 1, quantity: d('2') },
      ]);
      await call(
        'put',
        '/delivery/5/purchase/20',
        'NONE',
        order([1, '0']),
      ).expect(200);
      expect(prisma.purchase.delete).toHaveBeenCalledWith({
        where: { productId_userId: { productId: 1, userId: 20 } },
      });
      expect(prisma.journalEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          targetId: 20,
          details: {
            deliveryId: 5,
            onBehalf: true,
            changes: [{ productId: 1, from: '2.000', to: '0.000' }],
          },
        }) as unknown,
      });
      // The linked producer may do it too.
      is.referent = false;
      is.memberships = [
        { isBuyer: false, isProducer: true, isRegulator: false },
      ];
      prisma.delivery.findUnique.mockResolvedValue({
        ...delivery,
        producerId: 7,
      });
      await call(
        'put',
        '/delivery/5/purchase/20',
        'NONE',
        order([1, '0']),
      ).expect(200);
      expect(prisma.purchase.delete).toHaveBeenCalledTimes(1);
      // Refused, and written nowhere: a new quantity, a mix, an empty list, a regulator.
      prisma.purchase.delete.mockClear();
      prisma.purchase.upsert.mockClear();
      prisma.journalEntry.create.mockClear();
      is.referent = true;
      await call(
        'put',
        '/delivery/5/purchase/20',
        'NONE',
        order([1, '1']),
      ).expect(404);
      await call(
        'put',
        '/delivery/5/purchase/20',
        'NONE',
        order([1, '0'], [2, '1']),
      ).expect(404);
      await call('put', '/delivery/5/purchase/20', 'NONE', order()).expect(404);
      is.referent = false;
      is.memberships = [
        { isBuyer: true, isProducer: false, isRegulator: true, subgroupId: 4 },
      ];
      await call(
        'put',
        '/delivery/5/purchase/20',
        'NONE',
        order([1, '0']),
      ).expect(404);
      expect(prisma.purchase.delete).not.toHaveBeenCalled();
      expect(prisma.purchase.upsert).not.toHaveBeenCalled();
      expect(prisma.journalEntry.create).not.toHaveBeenCalled();
    });

    it('answers 404 when the account is no current buyer of the network', async () => {
      is.referent = true;
      prisma.networkMembership.findFirst.mockResolvedValue(null);
      await call(
        'put',
        '/delivery/5/purchase/20',
        'NONE',
        order([1, '1']),
      ).expect(404);
    });

    it('answers 403 to a buyer, to another producer and to a regulator of nobody', async () => {
      member(4);
      await call(
        'put',
        '/delivery/5/purchase/20',
        'NONE',
        order([1, '1']),
      ).expect(403);
      is.memberships = [
        { isBuyer: true, isProducer: true, isRegulator: false },
      ];
      await call(
        'put',
        '/delivery/5/purchase/20',
        'NONE',
        order([1, '1']),
      ).expect(403);
      expect(prisma.purchase.upsert).not.toHaveBeenCalled();
    });

    it('answers 409 once the delivery is frozen, and for an inactive network', async () => {
      is.referent = true;
      member(null);
      is.lockable = false;
      expect(
        body(
          await call(
            'put',
            '/delivery/5/purchase/20',
            'NONE',
            order([1, '1']),
          ).expect(409),
        ).code,
      ).toBe('DELIVERY_STATE');
      is.lockable = true;
      is.active = false;
      expect(
        body(
          await call(
            'put',
            '/delivery/5/purchase/20',
            'NONE',
            order([1, '1']),
          ).expect(409),
        ).code,
      ).toBe('NETWORK_INACTIVE');
    });
  });

  describe('GET /delivery/:id/purchase (G9)', () => {
    const bea = { id: 20, firstName: 'Béa', lastName: 'Arnaud' };
    const zoe = { id: 21, firstName: 'Zoé', lastName: 'Zola' };

    it('gives a manager the grid: buyers by name, the products, and the cells that have a purchase', async () => {
      is.referent = true;
      prisma.networkMembership.findMany.mockResolvedValue([
        { subgroupId: 4, user: zoe },
        { subgroupId: null, user: bea },
      ]);
      prisma.purchase.findMany.mockResolvedValue([
        { userId: 20, productId: 1, quantity: d('2'), user: bea },
        // Left the network since: still in the grid of the whole delivery.
        {
          userId: 30,
          productId: 2,
          quantity: d('1.5'),
          user: { id: 30, firstName: 'Cam', lastName: 'Zed' },
        },
      ]);
      prisma.product.findMany.mockResolvedValue([]);
      const res = await call('get', '/delivery/5/purchase').expect(200);
      expect(body(res).users).toEqual([
        { ...bea, subgroupId: null },
        { id: 30, firstName: 'Cam', lastName: 'Zed', subgroupId: null },
        { ...zoe, subgroupId: 4 },
      ]);
      expect(body(res).quantities).toEqual([
        { userId: 20, productId: 1, quantity: '2.000' },
        { userId: 30, productId: 2, quantity: '1.500' },
      ]);
      expect(body(res).products).toEqual([]);
    });

    it('limits a regulator to their subgroups, in the buyers and in the purchases', async () => {
      is.memberships = [
        { isBuyer: true, isProducer: false, isRegulator: true, subgroupId: 4 },
      ];
      prisma.networkMembership.findMany
        .mockResolvedValueOnce(is.memberships)
        .mockResolvedValueOnce([{ subgroupId: 4, user: bea }]);
      prisma.purchase.findMany.mockResolvedValue([]);
      await call('get', '/delivery/5/purchase').expect(200);
      const [members] = prisma.networkMembership.findMany.mock.calls[1] as [
        { where: object },
      ];
      expect(members.where).toMatchObject({ subgroupId: { in: [4] } });
      expect(prisma.purchase.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { product: { deliveryId: 5 }, userId: { in: [20] } },
        }),
      );
    });

    it('answers 403 to a regulator who asks for another subgroup, and to a plain buyer', async () => {
      is.memberships = [
        { isBuyer: true, isProducer: false, isRegulator: true, subgroupId: 4 },
      ];
      await call('get', '/delivery/5/purchase?subgroupId=5').expect(403);
      is.memberships = [buyer];
      await call('get', '/delivery/5/purchase').expect(403);
    });

    it('gives the totals of the grid on /summary, with the same rights (G11)', async () => {
      is.referent = true;
      prisma.networkMembership.findMany.mockResolvedValue([
        { subgroupId: null, user: bea },
      ]);
      prisma.purchase.findMany.mockResolvedValue([]);
      prisma.product.findMany.mockResolvedValue([]);
      const res = await call('get', '/delivery/5/purchase/summary').expect(200);
      expect(body(res)).toEqual({
        products: [],
        buyers: [
          {
            userId: 20,
            firstName: 'Béa',
            lastName: 'Arnaud',
            subgroupId: null,
            weightKg: '0.000',
            amountCents: 0,
            lines: [],
          },
        ],
        totals: { weightKg: '0.000', amountCents: 0 },
      });
    });

    it('limits /summary of a regulator to their subgroups, and answers 403 for another one (G11)', async () => {
      is.memberships = [
        { isBuyer: true, isProducer: false, isRegulator: true, subgroupId: 4 },
      ];
      prisma.networkMembership.findMany
        .mockResolvedValueOnce(is.memberships)
        .mockResolvedValueOnce([{ subgroupId: 4, user: bea }]);
      prisma.purchase.findMany.mockResolvedValue([]);
      prisma.product.findMany.mockResolvedValue([]);
      const res = await call('get', '/delivery/5/purchase/summary').expect(200);
      expect(body(res).buyers).toHaveLength(1);
      const [members] = prisma.networkMembership.findMany.mock.calls[1] as [
        { where: object },
      ];
      expect(members.where).toMatchObject({ subgroupId: { in: [4] } });
      expect(prisma.purchase.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { product: { deliveryId: 5 }, userId: { in: [20] } },
        }),
      );
      await call('get', '/delivery/5/purchase/summary?subgroupId=5').expect(
        403,
      );
      expect(prisma.purchase.findMany).toHaveBeenCalledTimes(1);
    });

    it('gives the Excel and PDF files of the summary, with the same rights (G11)', async () => {
      is.referent = true;
      prisma.networkMembership.findMany.mockResolvedValue([
        { subgroupId: null, user: bea },
      ]);
      prisma.purchase.findMany.mockResolvedValue([]);
      prisma.product.findMany.mockResolvedValue([]);
      for (const [file, type, head] of [
        ['summary.xlsx', 'spreadsheetml.sheet', 'PK'],
        ['summary.pdf', 'application/pdf', '%PDF'],
        ['cards.pdf', 'application/pdf', '%PDF'],
      ]) {
        const res = await call('get', `/delivery/5/purchase/${file}`)
          .buffer(true)
          .parse((r, done) => {
            const chunks: Buffer[] = [];
            r.on('data', (c: Buffer) => chunks.push(c));
            r.on('end', () => done(null, Buffer.concat(chunks)));
          })
          .expect(200);
        expect(res.headers['content-type']).toContain(type);
        expect(res.headers['content-disposition']).toContain(
          `attachment; filename="commande-5-`,
        );
        expect(res.headers['cache-control']).toBe('no-store');
        expect((res.body as Buffer).subarray(0, head.length).toString()).toBe(
          head,
        );
        // T3: each download is in the action log, with the file name and no name of a person.
        expect(prisma.journalEntry.create).toHaveBeenLastCalledWith({
          data: {
            action: 'EXPORT_DOWNLOADED',
            authorId: 7,
            targetType: 'Delivery',
            targetId: 5,
            details: { file },
          },
        });
      }
      expect(prisma.journalEntry.create).toHaveBeenCalledTimes(3);
    });

    it('writes no log line for a refused download (T3)', async () => {
      await call('get', '/delivery/5/purchase/summary.xlsx').expect(403);
      expect(prisma.journalEntry.create).not.toHaveBeenCalled();
    });

    it('says that a file is partial for a regulator, and checks the empty option (G11)', async () => {
      is.memberships = [
        { isBuyer: true, isProducer: false, isRegulator: true, subgroupId: 4 },
      ];
      prisma.networkMembership.findMany
        .mockResolvedValueOnce(is.memberships)
        .mockResolvedValueOnce([]);
      prisma.purchase.findMany.mockResolvedValue([]);
      prisma.product.findMany.mockResolvedValue([]);
      const res = await call(
        'get',
        '/delivery/5/purchase/summary.xlsx?empty=true',
      )
        .buffer(true)
        .parse((r, done) => {
          const chunks: Buffer[] = [];
          r.on('data', (c: Buffer) => chunks.push(c));
          r.on('end', () => done(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(res.headers['content-disposition']).toContain(
        'recapitulatif-extrait.xlsx',
      );
      await call('get', '/delivery/5/purchase/summary.xlsx?empty=maybe').expect(
        400,
      );
    });

    it('answers 403 on the Excel and PDF files to a plain buyer (G11)', async () => {
      is.memberships = [buyer];
      await call('get', '/delivery/5/purchase/summary.xlsx').expect(403);
      await call('get', '/delivery/5/purchase/summary.pdf').expect(403);
      await call('get', '/delivery/5/purchase/cards.pdf').expect(403);
    });

    it('answers 403 on /summary to a plain buyer (G11)', async () => {
      is.memberships = [buyer];
      await call('get', '/delivery/5/purchase/summary').expect(403);
    });

    it('answers 400 for a subgroupId that is no number', async () => {
      is.referent = true;
      await call('get', '/delivery/5/purchase?subgroupId=abc').expect(400);
    });
  });
  describe('crosstab of a network (G12)', () => {
    it('is hidden while the parity flag is off', async () => {
      parity = false;
      await call('get', '/network/2/crosstab').expect(404);
      await call('get', '/network/2/crosstab/pdf').expect(404);
    });

    it('answers 404 to someone who is no member of the network', async () => {
      is.memberships = [];
      await call('get', '/network/2/crosstab').expect(404);
    });

    it('gives an empty table, and its PDF, when the network has no delivery', async () => {
      prisma.delivery.findMany.mockResolvedValue([]);
      prisma.delivery.count.mockResolvedValue(0);
      const res = await call(
        'get',
        '/network/2/crosstab?state=OPEN,FROZEN',
      ).expect(200);
      expect(body(res)).toEqual({
        deliveries: [],
        total: 0,
        pageSize: 10,
        buyers: [],
        totals: { amounts: [], totalCents: 0 },
      });
      expect(res.headers['cache-control']).toBe('no-store');
      const pdf = await call('get', '/network/2/crosstab/pdf')
        .buffer(true)
        .parse((r, done) => {
          const chunks: Buffer[] = [];
          r.on('data', (c: Buffer) => chunks.push(c));
          r.on('end', () => done(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(pdf.headers['content-type']).toContain('application/pdf');
      expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
      // T3: only the file is logged, not the table on the screen.
      expect(prisma.journalEntry.create).toHaveBeenCalledTimes(1);
      expect(prisma.journalEntry.create).toHaveBeenCalledWith({
        data: {
          action: 'EXPORT_DOWNLOADED',
          authorId: 7,
          targetType: 'Network',
          targetId: 2,
          details: { file: 'crosstab.pdf' },
        },
      });
    });

    it('logs the admin, not the member, for a download in a support session', async () => {
      prisma.delivery.findMany.mockResolvedValue([]);
      prisma.delivery.count.mockResolvedValue(0);
      await request(app.getHttpServer())
        .get('/network/2/crosstab/pdf')
        .set('x-role', 'NONE')
        .set('x-impersonated-by', '3')
        .expect(200);
      expect(prisma.journalEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          action: 'EXPORT_DOWNLOADED',
          authorId: 3,
        }) as unknown,
      });
    });

    it('answers 400 for an unknown state', async () => {
      await call('get', '/network/2/crosstab?state=NOPE').expect(400);
    });

    describe('rights, with two deliveries and purchases', () => {
      const bea = { id: 20, firstName: 'Béa', lastName: 'Arnaud' };
      const zoe = { id: 21, firstName: 'Zoé', lastName: 'Zola' };
      // 6 is linked to the caller (id 7), 5 to someone else.
      const d5 = { ...delivery, id: 5, name: 'Janvier', producerId: 9 };
      const d6 = { ...delivery, id: 6, name: 'Février', producerId: 7 };
      const members = [
        { subgroupId: 4, user: bea },
        { subgroupId: null, user: zoe },
      ];
      // Béa ordered 1 pot at 5,00 €, Zoé 2 pots, in each delivery.
      const bought = [
        { userId: 20, productId: 1, quantity: d('1'), user: bea },
        { userId: 21, productId: 1, quantity: d('2'), user: zoe },
      ];

      const setup = (memberships: object[]) => {
        is.memberships = memberships;
        prisma.delivery.findMany.mockResolvedValue([d6, d5]);
        prisma.delivery.count.mockResolvedValue(2);
        prisma.delivery.findUnique.mockImplementation(
          ({ where }: { where: { id: number } }) =>
            Promise.resolve(where.id === 6 ? d6 : d5),
        );
        // The counts of purchases of the list: nothing.
        prisma.$queryRaw.mockResolvedValue([]);
        // The context of the caller has no `user` filter; the buyers of the grid have one.
        prisma.networkMembership.findMany.mockImplementation(
          ({
            where,
          }: {
            where: { user?: object; subgroupId?: { in: number[] } };
          }) =>
            Promise.resolve(
              where.user
                ? members.filter(
                    (m) =>
                      !where.subgroupId ||
                      (m.subgroupId !== null &&
                        where.subgroupId.in.includes(m.subgroupId)),
                  )
                : is.memberships,
            ),
        );
        prisma.product.findMany.mockResolvedValue([
          {
            id: 1,
            name: 'Miel',
            priceCents: 500,
            unit: 'pot',
            packageQuantity: null,
            quota: null,
            quantum: d('1'),
            unitWeight: null,
            description: '',
            imageKey: null,
            position: 1,
          },
        ]);
        prisma.purchase.findMany.mockImplementation(
          ({ where }: { where: { userId?: { in: number[] } } }) =>
            Promise.resolve(
              bought.filter(
                (p) => !where.userId || where.userId.in.includes(p.userId),
              ),
            ),
        );
      };
      const table = async () =>
        body(await call('get', '/network/2/crosstab').expect(200));

      it('answers 403 to a plain buyer', async () => {
        setup([buyer]);
        await call('get', '/network/2/crosstab').expect(403);
        await call('get', '/network/2/crosstab/pdf').expect(403);
      });

      it('gives a manager every delivery and every buyer', async () => {
        is.referent = true;
        setup([]);
        const data = await table();
        expect((data.deliveries as { id: number }[]).map((x) => x.id)).toEqual([
          6, 5,
        ]);
        expect(data.buyers).toEqual([
          {
            userId: 20,
            firstName: 'Béa',
            lastName: 'Arnaud',
            amounts: [500, 500],
            totalCents: 1000,
          },
          {
            userId: 21,
            firstName: 'Zoé',
            lastName: 'Zola',
            amounts: [1000, 1000],
            totalCents: 2000,
          },
        ]);
        expect(data.totals).toEqual({
          amounts: [1500, 1500],
          totalCents: 3000,
        });
      });

      it('limits a regulator to the buyers of their subgroup, in each delivery', async () => {
        setup([
          {
            isBuyer: false,
            isProducer: false,
            isRegulator: true,
            subgroupId: 4,
          },
        ]);
        const data = await table();
        expect((data.deliveries as { id: number }[]).map((x) => x.id)).toEqual([
          6, 5,
        ]);
        expect(data.buyers).toEqual([
          {
            userId: 20,
            firstName: 'Béa',
            lastName: 'Arnaud',
            amounts: [500, 500],
            totalCents: 1000,
          },
        ]);
        expect(data.totals).toEqual({ amounts: [500, 500], totalCents: 1000 });
      });

      it('gives a producer only their own deliveries', async () => {
        setup([
          {
            isBuyer: false,
            isProducer: true,
            isRegulator: false,
            subgroupId: null,
          },
        ]);
        const data = await table();
        expect((data.deliveries as { id: number }[]).map((x) => x.id)).toEqual([
          6,
        ]);
        expect(data.totals).toEqual({ amounts: [1500], totalCents: 1500 });
        expect(
          (data.buyers as { amounts: number[] }[]).map((b) => b.amounts),
        ).toEqual([[500], [1000]]);
      });
    });
  });
});
