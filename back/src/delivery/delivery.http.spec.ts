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
import { ProductService } from './product.service';

/** Real controller, services and guards; the account comes from headers. */
/** `scope=mine`: linked to the caller (id 7), or with a purchase of theirs. */
const MINE = {
  OR: [
    { producerId: 7 },
    { products: { some: { purchases: { some: { userId: 7 } } } } },
  ],
};

/** The filter of a delivery with no purchase (ADR 0008, section 2). */
const NO_PURCHASE = { none: { purchases: { some: {} } } };

describe('Delivery routes (HTTP, real guards)', () => {
  let app: INestApplication<App>;
  let parity = true;
  /** What the account is in network 2: referent, and the roles of its current membership (none = not a member). */
  let is: {
    referent: boolean;
    memberships: {
      isProducer: boolean;
      isBuyer?: boolean;
      isCandidate?: boolean;
    }[];
  };
  const prisma = {
    network: { findFirst: jest.fn() },
    delivery: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
    },
    product: { findMany: jest.fn(), createMany: jest.fn() },
    networkMembership: { findMany: jest.fn(), count: jest.fn() },
    commune: { count: jest.fn() },
    journalEntry: { create: jest.fn() },
    $transaction: jest.fn(),
    purchase: { groupBy: jest.fn() },
    $queryRaw: jest.fn(),
  };
  const row = {
    id: 5,
    networkId: 2,
    name: 'Janvier 2027',
    state: 'OPEN',
    producerId: 7,
    description: '<p>Bio</p>',
    freezeDate: new Date('2027-01-10'),
    distributionDate: null,
    producer: { id: 7, firstName: 'Ana', lastName: 'Roy' },
  };
  const dto = {
    id: 5,
    networkId: 2,
    name: 'Janvier 2027',
    state: 'OPEN',
    producer: { id: 7, firstName: 'Ana', lastName: 'Roy' },
    description: '<p>Bio</p>',
    freezeDate: '2027-01-10',
    distributionDate: null,
    purchaseCount: 0,
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [DeliveryController],
      providers: [
        DeliveryService,
        ProductService,
        {
          provide: MinioService,
          useValue: { publicUrl: (key: string) => `/img/${key}` },
        },
        PermissionService,
        { provide: PrismaService, useValue: prisma },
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
    is = { referent: false, memberships: [] };
    prisma.$transaction.mockImplementation((work: (tx: unknown) => unknown) =>
      work(prisma),
    );
    // No purchase: the count of purchases and the row lock answer nothing.
    prisma.$queryRaw.mockResolvedValue([]);
    prisma.purchase.groupBy.mockResolvedValue([]);
    prisma.network.findFirst.mockResolvedValue({
      id: 2,
      communeId: 9,
      active: true,
    });
    prisma.networkMembership.findMany.mockImplementation(() =>
      Promise.resolve(is.memberships),
    );
    prisma.networkMembership.count.mockImplementation(
      ({ where }: { where: { isReferent?: boolean } }) =>
        Promise.resolve(Number(where.isReferent ? is.referent : 1)),
    );
    prisma.commune.count.mockResolvedValue(0);
    prisma.delivery.findUnique.mockResolvedValue(row);
    prisma.product.findMany.mockResolvedValue([]);
    prisma.delivery.findMany.mockResolvedValue([row]);
    prisma.delivery.count.mockResolvedValue(1);
    prisma.delivery.create.mockResolvedValue(row);
    prisma.delivery.update.mockResolvedValue(row);
  });

  const http = () => request(app.getHttpServer());
  const call = (
    method: 'get' | 'post' | 'put' | 'delete',
    path: string,
    role = 'NONE',
    payload?: object,
  ) =>
    http()
      [method](path)
      .set('x-role', role)
      .set('Origin', 'http://localhost')
      .send(payload);
  const producer = () => (is.memberships = [{ isProducer: true }]);
  const buyer = () => (is.memberships = [{ isProducer: false, isBuyer: true }]);
  /** A pending candidacy: a current membership with no role yet. */
  const candidate = () =>
    (is.memberships = [{ isProducer: false, isCandidate: true }]);
  const logged = (action: string, details?: object) =>
    expect(prisma.journalEntry.create).toHaveBeenCalledWith({
      data: {
        action,
        authorId: 7,
        targetType: 'Delivery',
        targetId: 5,
        ...(details && { details }),
      },
    });

  it('is hidden like an unknown route while the parity flag is off', async () => {
    parity = false;
    await call('get', '/network/2/delivery', 'NATIONAL_ADMIN').expect(404);
    await call('get', '/delivery/5', 'NATIONAL_ADMIN').expect(404);
    await call('post', '/network/2/delivery', 'NATIONAL_ADMIN', {}).expect(404);
    await call('post', '/delivery/5/state', 'NATIONAL_ADMIN', {
      state: 'OPEN',
    }).expect(404);
    expect(prisma.delivery.create).not.toHaveBeenCalled();
  });

  describe('read', () => {
    it('shows a member the deliveries from state B on, as a page', async () => {
      buyer();
      const res = await call('get', '/network/2/delivery?page=2').expect(200);
      expect(res.body).toEqual({ items: [dto], total: 1, pageSize: 10 });
      expect(prisma.delivery.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            AND: [
              { networkId: 2 },
              { OR: [{ state: { not: 'PREPARATION' } }] },
              {},
              {},
            ],
          },
          skip: 10,
          take: 10,
        }),
      );
    });

    it('adds the own state A deliveries of a producer, all of them for a manager', async () => {
      producer();
      await call('get', '/network/2/delivery?state=OPEN,PREPARATION').expect(
        200,
      );
      expect(prisma.delivery.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: {
            AND: [
              { networkId: 2 },
              {
                OR: [
                  { state: { not: 'PREPARATION' } },
                  { state: 'PREPARATION', producerId: 7 },
                ],
              },
              { state: { in: ['OPEN', 'PREPARATION'] } },
              {},
            ],
          },
        }),
      );
      await call('get', '/network/2/delivery', 'NATIONAL_ADMIN').expect(200);
      expect(prisma.delivery.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: { AND: [{ networkId: 2 }, {}, {}, {}] },
        }),
      );
    });

    it('limits the list to the deliveries linked to the caller with scope=mine (P1)', async () => {
      producer();
      await call('get', '/network/2/delivery?scope=mine').expect(200);
      // Added to the visibility rules: another producer's state A stays hidden.
      expect(prisma.delivery.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: {
            AND: [
              { networkId: 2 },
              {
                OR: [
                  { state: { not: 'PREPARATION' } },
                  { state: 'PREPARATION', producerId: 7 },
                ],
              },
              {},
              MINE,
            ],
          },
        }),
      );
      await call(
        'get',
        '/network/2/delivery?scope=mine',
        'NATIONAL_ADMIN',
      ).expect(200);
      expect(prisma.delivery.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: { AND: [{ networkId: 2 }, {}, {}, MINE] },
        }),
      );
      await call('get', '/network/2/delivery?scope=all').expect(400);
    });

    it('answers 404 to someone who is not a member, and to a hidden network', async () => {
      await call('get', '/network/2/delivery').expect(404);
      await call('get', '/delivery/5').expect(404);
      prisma.network.findFirst.mockResolvedValue(null);
      await call('get', '/network/2/delivery', 'NATIONAL_ADMIN').expect(404);
      await call('get', '/delivery/5', 'NATIONAL_ADMIN').expect(404);
    });

    it('answers 404 to a candidate who is not accepted yet (list and detail)', async () => {
      candidate();
      await call('get', '/network/2/delivery').expect(404);
      await call('get', '/delivery/5').expect(404);
    });

    it('gives the number of purchases of a delivery', async () => {
      prisma.$queryRaw.mockResolvedValue([{ deliveryId: 5, count: BigInt(3) }]);
      const res = await call('get', '/delivery/5', 'NATIONAL_ADMIN').expect(
        200,
      );
      expect((res.body as { purchaseCount: number }).purchaseCount).toBe(3);
    });

    it('hides a state A delivery from a buyer and from another producer', async () => {
      prisma.delivery.findUnique.mockResolvedValue({
        ...row,
        state: 'PREPARATION',
      });
      buyer();
      await call('get', '/delivery/5').expect(404);
      is.memberships = [{ isProducer: true }];
      await call('get', '/delivery/5').expect(200);
      prisma.delivery.findUnique.mockResolvedValue({
        ...row,
        state: 'PREPARATION',
        producerId: 99,
      });
      await call('get', '/delivery/5').expect(404);
      await call('get', '/delivery/5', 'NATIONAL_ADMIN').expect(200);
    });

    it('refuses a bad filter or an unknown id', async () => {
      await call(
        'get',
        '/network/2/delivery?state=NOPE',
        'NATIONAL_ADMIN',
      ).expect(400);
      await call('get', '/network/2/delivery?page=0', 'NATIONAL_ADMIN').expect(
        400,
      );
      await call('get', '/delivery/0', 'NATIONAL_ADMIN').expect(400);
      prisma.delivery.findUnique.mockResolvedValue(null);
      await call('get', '/delivery/5', 'NATIONAL_ADMIN').expect(404);
    });
  });

  describe('create', () => {
    it('names the delivery after the month in Paris, not in UTC', async () => {
      jest.useFakeTimers({
        now: new Date('2027-01-31T23:30:00Z'),
        advanceTimers: true,
      });
      try {
        await call('post', '/network/2/delivery', 'NATIONAL_ADMIN', {}).expect(
          201,
        );
      } finally {
        jest.useRealTimers();
      }
      const { data } = (
        prisma.delivery.create.mock.calls[0] as [{ data: { name: string } }]
      )[0];
      expect(data.name).toBe('Février 2027');
    });

    it('names the delivery after the month by default, and journals it', async () => {
      await call('post', '/network/2/delivery', 'NATIONAL_ADMIN', {}).expect(
        201,
      );
      const { data } = (
        prisma.delivery.create.mock.calls[0] as [{ data: { name: string } }]
      )[0];
      expect(data.name).toMatch(/^[A-ZÉÛ][a-zéû]+ \d{4}$/);
      logged('DELIVERY_CREATED');
    });

    describe('by copy (P12)', () => {
      const products = [
        {
          name: 'Pommes',
          priceCents: 250,
          unit: '500g',
          packageQuantity: null,
          quantum: 1,
          unitWeight: 0.5,
          description: '',
          imageKey: 'a.png',
        },
        {
          name: 'Poires',
          priceCents: 300,
          unit: 'kg',
          packageQuantity: null,
          quantum: 1,
          unitWeight: null,
          description: '',
          imageKey: null,
        },
      ];

      it('takes name, description and products, without quota, and what the request sends wins', async () => {
        prisma.product.findMany.mockResolvedValue(products);
        // The copy is delivery 9: the products are read from 5 and written to 9.
        prisma.delivery.create.mockResolvedValue({ ...row, id: 9 });
        await call('post', '/network/2/delivery', 'NATIONAL_ADMIN', {
          copyFromId: 5,
          freezeDate: '2027-02-01',
        }).expect(201);
        expect(prisma.delivery.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              name: 'Janvier 2027',
              description: '<p>Bio</p>',
              freezeDate: new Date('2027-02-01'),
            }) as object,
          }),
        );
        expect(prisma.product.findMany).toHaveBeenCalledWith(
          expect.objectContaining({ where: { deliveryId: 5 } }),
        );
        // The products of the source are locked before they are read.
        expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
        expect(prisma.product.createMany).toHaveBeenCalledWith({
          data: [
            { ...products[0], deliveryId: 9, position: 0 },
            { ...products[1], deliveryId: 9, position: 1 },
          ],
        });
        // No quota is read, so none is copied.
        const select = (
          prisma.product.findMany.mock.calls[0] as [
            { select: Record<string, boolean> },
          ]
        )[0].select;
        expect(select).not.toHaveProperty('quota');
        await call('post', '/network/2/delivery', 'NATIONAL_ADMIN', {
          copyFromId: 5,
          name: 'Février',
          description: 'Autre',
        }).expect(201);
        expect(prisma.delivery.create).toHaveBeenLastCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({
              name: 'Février',
              description: 'Autre',
            }) as object,
          }),
        );
      });

      it('copies a delivery that is over (state E)', async () => {
        prisma.delivery.findUnique.mockResolvedValue({
          ...row,
          state: 'TERMINATED',
        });
        await call('post', '/network/2/delivery', 'NATIONAL_ADMIN', {
          copyFromId: 5,
        }).expect(201);
        expect(prisma.product.createMany).toHaveBeenCalled();
      });

      it('lets a producer copy their own delivery only', async () => {
        producer();
        await call('post', '/network/2/delivery', 'NONE', {
          copyFromId: 5,
        }).expect(201);
        prisma.delivery.create.mockClear();
        prisma.delivery.findUnique.mockResolvedValue({
          ...row,
          producerId: 99,
        });
        await call('post', '/network/2/delivery', 'NONE', {
          copyFromId: 5,
        }).expect(403);
        expect(prisma.delivery.create).not.toHaveBeenCalled();
      });

      it('answers 404 for a delivery the caller cannot see, and 400 on a change', async () => {
        prisma.delivery.findUnique.mockResolvedValue(null);
        await call('post', '/network/2/delivery', 'NATIONAL_ADMIN', {
          copyFromId: 5,
        }).expect(404);
        expect(prisma.delivery.create).not.toHaveBeenCalled();
        // copyFromId belongs to the creation only.
        await call('put', '/delivery/5', 'NATIONAL_ADMIN', {
          copyFromId: 5,
        }).expect(400);
      });
    });

    it('lets a producer create, linked to them, and no other producer', async () => {
      producer();
      await call('post', '/network/2/delivery', 'NONE', { name: 'Fév' }).expect(
        201,
      );
      expect(prisma.delivery.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            name: 'Fév',
            producerId: 7,
          }) as object,
        }),
      );
      const res = await call('post', '/network/2/delivery', 'NONE', {
        producerId: 8,
      }).expect(403);
      expect((res.body as { code: string }).code).toBe('FIELD_NOT_ALLOWED');
    });

    it('refuses a buyer (403) and someone outside the network (404)', async () => {
      buyer();
      await call('post', '/network/2/delivery', 'NONE', {}).expect(403);
      is.memberships = [];
      await call('post', '/network/2/delivery', 'NONE', {}).expect(404);
      candidate();
      await call('post', '/network/2/delivery', 'NONE', {}).expect(404);
      expect(prisma.delivery.create).not.toHaveBeenCalled();
    });

    it('lets a manager who is also a producer create a delivery with no linked producer', async () => {
      is = { referent: true, memberships: [{ isProducer: true }] };
      await call('post', '/network/2/delivery', 'NONE', {}).expect(201);
      await call('post', '/network/2/delivery', 'NONE', {
        producerId: null,
      }).expect(201);
      const [first, second] = prisma.delivery.create.mock.calls as [
        { data: { producerId: number | null } },
      ][];
      expect(first[0].data.producerId).toBe(7);
      expect(second[0].data.producerId).toBeNull();
    });

    it('lets a manager link a producer of the network, and refuses another account', async () => {
      await call('post', '/network/2/delivery', 'NATIONAL_ADMIN', {
        producerId: 8,
      }).expect(201);
      prisma.networkMembership.count.mockResolvedValue(0);
      const res = await call('post', '/network/2/delivery', 'NATIONAL_ADMIN', {
        producerId: 9,
      }).expect(400);
      expect((res.body as { message: string[] }).message).toEqual([
        'producerId must be a producer of this network',
      ]);
    });

    it('answers 409 NETWORK_INACTIVE for an inactive network', async () => {
      prisma.network.findFirst.mockResolvedValue({
        id: 2,
        communeId: 9,
        active: false,
      });
      const res = await call(
        'post',
        '/network/2/delivery',
        'NATIONAL_ADMIN',
        {},
      ).expect(409);
      expect((res.body as { code: string }).code).toBe('NETWORK_INACTIVE');
    });

    it('cleans the description, and checks the fields', async () => {
      await call('post', '/network/2/delivery', 'NATIONAL_ADMIN', {
        description: '<p onclick="x()">Bio</p><script>alert(1)</script>',
        freezeDate: '2027-01-10',
      }).expect(201);
      expect(prisma.delivery.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            description: '<p>Bio</p>',
            freezeDate: new Date('2027-01-10'),
          }) as object,
        }),
      );
      const bad = [
        { name: '   ' },
        { name: 'a'.repeat(101) },
        { freezeDate: '2027-02-30' },
        { freezeDate: '2027-01-10T10:00:00Z' },
        { distributionDate: 'demain' },
        { description: `<p>${'a'.repeat(20_000)}</p>` },
        { producerId: 0 },
        { description: null },
        { name: null },
        { freezeDate: '0000-01-01' },
        { state: 'OPEN' },
        { copyFromId: 0 },
        { copyFromId: null },
        { copyFromId: '3' },
      ];
      for (const payload of bad)
        await call(
          'post',
          '/network/2/delivery',
          'NATIONAL_ADMIN',
          payload,
        ).expect(400);
    });
  });

  describe('update', () => {
    const edit = { name: 'Nouveau', freezeDate: null };

    it('lets a manager change it, clear a date and unlink the producer', async () => {
      await call('put', '/delivery/5', 'NATIONAL_ADMIN', {
        ...edit,
        producerId: null,
      }).expect(200);
      expect(prisma.delivery.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 5, state: 'OPEN', producerId: 7 },
          data: {
            name: 'Nouveau',
            producerId: null,
            description: undefined,
            freezeDate: null,
            distributionDate: undefined,
          },
        }),
      );
      logged('DELIVERY_UPDATED');
    });

    it('lets the linked producer change it, but not the producer link', async () => {
      producer();
      await call('put', '/delivery/5', 'NONE', edit).expect(200);
      await call('put', '/delivery/5', 'NONE', { producerId: 7 }).expect(200);
      const res = await call('put', '/delivery/5', 'NONE', {
        producerId: 8,
      }).expect(403);
      expect((res.body as { code: string }).code).toBe('FIELD_NOT_ALLOWED');
    });

    it('lets a referent change a delivery of their network', async () => {
      is = { referent: true, memberships: [] };
      prisma.delivery.findUnique.mockResolvedValue({ ...row, producerId: 99 });
      await call('put', '/delivery/5', 'NONE', edit).expect(200);
      await call('post', '/delivery/5/state', 'NONE', {
        state: 'ADMINS',
      }).expect(200);
      await call('delete', '/delivery/5', 'NONE').expect(204);
    });

    it('does not check a producer link that does not change (G7)', async () => {
      // The linked producer lost the role: a form that sends every field still renames the delivery.
      prisma.networkMembership.count.mockResolvedValue(0);
      await call('put', '/delivery/5', 'NATIONAL_ADMIN', {
        ...edit,
        producerId: 7,
      }).expect(200);
      const { data } = (
        prisma.delivery.update.mock.calls[0] as [
          { data: { producerId?: number } },
        ]
      )[0];
      expect(data.producerId).toBeUndefined();
      // A new link is still checked.
      await call('put', '/delivery/5', 'NATIONAL_ADMIN', {
        ...edit,
        producerId: 8,
      }).expect(400);
    });

    it('lets the linked producer change it in state A and C, but not once a producer no more', async () => {
      producer();
      for (const state of ['PREPARATION', 'ADMINS']) {
        prisma.delivery.findUnique.mockResolvedValue({ ...row, state });
        await call('put', '/delivery/5', 'NONE', edit).expect(200);
      }
      buyer();
      await call('put', '/delivery/5', 'NONE', edit).expect(403);
    });

    it('answers 404, not 403, for a state A delivery of someone else', async () => {
      prisma.delivery.findUnique.mockResolvedValue({
        ...row,
        state: 'PREPARATION',
        producerId: 99,
      });
      for (const kind of ['buyer', 'producer'] as const) {
        if (kind === 'buyer') buyer();
        else producer();
        await call('put', '/delivery/5', 'NONE', edit).expect(404);
        await call('post', '/delivery/5/state', 'NONE', {
          state: 'OPEN',
        }).expect(404);
        await call('delete', '/delivery/5', 'NONE').expect(404);
      }
      expect(prisma.delivery.update).not.toHaveBeenCalled();
    });

    it('answers 400 when the linked producer account is erased meanwhile', async () => {
      prisma.delivery.update.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('fk', {
          code: 'P2003',
          clientVersion: 'test',
        }),
      );
      await call('put', '/delivery/5', 'NATIONAL_ADMIN', {
        producerId: 8,
      }).expect(400);
    });

    it('refuses another producer, a buyer and a producer of no delivery (403, nothing written)', async () => {
      prisma.delivery.findUnique.mockResolvedValue({ ...row, producerId: 99 });
      producer();
      const res = await call('put', '/delivery/5', 'NONE', edit).expect(403);
      expect((res.body as { code: string }).code).toBe('FORBIDDEN');
      await call('post', '/delivery/5/state', 'NONE', {
        state: 'FROZEN',
      }).expect(403);
      await call('delete', '/delivery/5', 'NONE').expect(403);
      buyer();
      await call('put', '/delivery/5', 'NONE', edit).expect(403);
      expect(prisma.delivery.update).not.toHaveBeenCalled();
      expect(prisma.delivery.delete).not.toHaveBeenCalled();
      expect(prisma.journalEntry.create).not.toHaveBeenCalled();
    });

    it('answers 409 DELIVERY_STATE once frozen or finished, or when the state changes meanwhile', async () => {
      for (const state of ['FROZEN', 'TERMINATED']) {
        prisma.delivery.findUnique.mockResolvedValue({ ...row, state });
        const res = await call(
          'put',
          '/delivery/5',
          'NATIONAL_ADMIN',
          edit,
        ).expect(409);
        expect((res.body as { code: string }).code).toBe('DELIVERY_STATE');
      }
      prisma.delivery.findUnique.mockResolvedValue(row);
      prisma.delivery.update.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('gone', {
          code: 'P2025',
          clientVersion: 'test',
        }),
      );
      await call('put', '/delivery/5', 'NATIONAL_ADMIN', edit).expect(409);
    });
  });

  describe('state', () => {
    const go = (state: string, role = 'NONE') =>
      call('post', '/delivery/5/state', role, { state });
    const update = () => prisma.delivery.update;

    it('lets a manager go to any state and journals the change', async () => {
      prisma.delivery.findUnique.mockResolvedValue({
        ...row,
        state: 'TERMINATED',
      });
      await go('PREPARATION', 'NATIONAL_ADMIN').expect(200);
      expect(update()).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 5,
            state: 'TERMINATED',
            producerId: 7,
            freezeDate: row.freezeDate,
          },
          data: { state: 'PREPARATION' },
        }),
      );
      logged('DELIVERY_STATE_CHANGED', {
        from: 'TERMINATED',
        to: 'PREPARATION',
        auto: false,
      });
    });

    it('fills an empty freeze date with today when it freezes, and keeps one that is set', async () => {
      prisma.delivery.findUnique.mockResolvedValue({
        ...row,
        freezeDate: null,
      });
      // 00:30 on 11 January in Paris, still the 10th in UTC.
      jest.useFakeTimers({
        now: new Date('2027-01-10T23:30:00Z'),
        advanceTimers: true,
      });
      try {
        await go('FROZEN', 'NATIONAL_ADMIN').expect(200);
      } finally {
        jest.useRealTimers();
      }
      const { data } = (
        update().mock.calls[0] as [{ data: { freezeDate: Date } }]
      )[0];
      expect(data.freezeDate.toISOString().slice(0, 10)).toBe('2027-01-11');
      prisma.delivery.findUnique.mockResolvedValue(row);
      update().mockClear();
      await go('FROZEN', 'NATIONAL_ADMIN').expect(200);
      expect(update()).toHaveBeenCalledWith(
        expect.objectContaining({ data: { state: 'FROZEN' } }),
      );
    });

    it('lets the linked producer go A to B to D to E, one step, and nothing else', async () => {
      producer();
      const step = async (from: string, to: string, status: number) => {
        prisma.delivery.findUnique.mockResolvedValue({ ...row, state: from });
        await go(to).expect(status);
      };
      await step('PREPARATION', 'OPEN', 200);
      await step('OPEN', 'FROZEN', 200);
      await step('FROZEN', 'TERMINATED', 200);
      update().mockClear();
      await step('PREPARATION', 'FROZEN', 403);
      await step('OPEN', 'PREPARATION', 403);
      await step('OPEN', 'ADMINS', 403);
      await step('TERMINATED', 'FROZEN', 403);
      expect(update()).not.toHaveBeenCalled();
    });

    it('does nothing when the state is already the asked one', async () => {
      await go('OPEN', 'NATIONAL_ADMIN').expect(200);
      expect(update()).not.toHaveBeenCalled();
      expect(prisma.journalEntry.create).not.toHaveBeenCalled();
    });

    it('does not open a delivery of an inactive network', async () => {
      prisma.network.findFirst.mockResolvedValue({
        id: 2,
        communeId: 9,
        active: false,
      });
      prisma.delivery.findUnique.mockResolvedValue({
        ...row,
        state: 'PREPARATION',
      });
      const res = await go('OPEN', 'NATIONAL_ADMIN').expect(409);
      expect((res.body as { code: string }).code).toBe('NETWORK_INACTIVE');
      await go('FROZEN', 'NATIONAL_ADMIN').expect(200);
    });

    it('refuses an unknown state, and uses POST only', async () => {
      await go('NOPE', 'NATIONAL_ADMIN').expect(400);
      await call('get', '/delivery/5/state', 'NATIONAL_ADMIN').expect(404);
    });
  });

  describe('delete', () => {
    it('refuses a delivery that has purchases, after locking its row (409 DELIVERY_NOT_EMPTY)', async () => {
      prisma.$queryRaw
        .mockResolvedValueOnce([{ id: 5 }])
        .mockResolvedValueOnce([{ deliveryId: 5, count: BigInt(2) }]);
      const res = await call('delete', '/delivery/5', 'NATIONAL_ADMIN').expect(
        409,
      );
      expect((res.body as { code: string }).code).toBe('DELIVERY_NOT_EMPTY');
      expect(prisma.delivery.delete).not.toHaveBeenCalled();
      expect(prisma.journalEntry.create).not.toHaveBeenCalled();
    });

    it('lets a manager and the linked producer delete, with a journal line', async () => {
      await call('delete', '/delivery/5', 'NATIONAL_ADMIN').expect(204);
      expect(prisma.delivery.delete).toHaveBeenCalledWith({
        where: { id: 5, producerId: 7 },
      });
      logged('DELIVERY_DELETED');
      producer();
      await call('delete', '/delivery/5', 'NONE').expect(204);
    });

    it('answers 404 when the delivery is gone meanwhile', async () => {
      prisma.delivery.delete.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('gone', {
          code: 'P2025',
          clientVersion: 'test',
        }),
      );
      await call('delete', '/delivery/5', 'NATIONAL_ADMIN').expect(404);
    });
  });

  describe('POST /network/:id/delivery/delete-empty (P20)', () => {
    const finished = (ids: number[]) => {
      prisma.delivery.findMany.mockResolvedValue(ids.map((id) => ({ id })));
      prisma.delivery.deleteMany.mockResolvedValue({ count: 1 });
    };

    it('deletes every finished delivery of the network for a manager, one journal line each', async () => {
      finished([5, 6]);
      await call('post', '/network/2/delivery/delete-empty', 'NATIONAL_ADMIN')
        .expect(200)
        .expect({ deleted: 2 });
      expect(prisma.delivery.findMany).toHaveBeenCalledWith({
        where: { networkId: 2, state: 'TERMINATED', products: NO_PURCHASE },
        select: { id: true },
      });
      expect(prisma.delivery.deleteMany).toHaveBeenCalledTimes(2);
      expect(prisma.delivery.deleteMany).toHaveBeenCalledWith({
        where: {
          AND: [
            { networkId: 2, state: 'TERMINATED', products: NO_PURCHASE },
            { id: 5 },
          ],
        },
      });
      logged('DELIVERY_DELETED');
      expect(prisma.journalEntry.create).toHaveBeenCalledTimes(2);
    });

    it('keeps and does not journal a delivery that changed meanwhile', async () => {
      finished([5, 6]);
      prisma.delivery.deleteMany
        .mockResolvedValueOnce({ count: 0 })
        .mockResolvedValueOnce({ count: 1 });
      await call('post', '/network/2/delivery/delete-empty', 'NATIONAL_ADMIN')
        .expect(200)
        .expect({ deleted: 1 });
      expect(prisma.journalEntry.create).toHaveBeenCalledTimes(1);
      finished([5]);
      prisma.delivery.deleteMany.mockResolvedValue({ count: 0 });
      prisma.journalEntry.create.mockClear();
      await call('post', '/network/2/delivery/delete-empty', 'NATIONAL_ADMIN')
        .expect(200)
        .expect({ deleted: 0 });
      expect(prisma.journalEntry.create).not.toHaveBeenCalled();
    });

    it('limits a producer to their own deliveries', async () => {
      producer();
      finished([5]);
      await call('post', '/network/2/delivery/delete-empty', 'NONE')
        .expect(200)
        .expect({ deleted: 1 });
      expect(prisma.delivery.findMany).toHaveBeenCalledWith({
        where: {
          networkId: 2,
          state: 'TERMINATED',
          producerId: 7,
          products: NO_PURCHASE,
        },
        select: { id: true },
      });
    });

    it('answers 403 to a buyer and 404 to someone who is not a member', async () => {
      buyer();
      await call('post', '/network/2/delivery/delete-empty', 'NONE').expect(
        403,
      );
      is.memberships = [];
      await call('post', '/network/2/delivery/delete-empty', 'NONE').expect(
        404,
      );
      expect(prisma.delivery.deleteMany).not.toHaveBeenCalled();
    });

    it('is hidden like an unknown route while the parity flag is off', async () => {
      parity = false;
      await call(
        'post',
        '/network/2/delivery/delete-empty',
        'NATIONAL_ADMIN',
      ).expect(404);
    });
  });
});
