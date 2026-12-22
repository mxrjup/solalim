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
import { PrismaService } from '../prisma/prisma.service';
import { PurchaseHistoryController } from './purchase-history.controller';
import { lineCents, PurchaseHistoryService } from './purchase-history.service';

const d = (value: string) => new Prisma.Decimal(value);

describe('lineCents', () => {
  it('rounds the line to the cent, half up', () => {
    expect(lineCents(d('1.5'), 333)).toBe(500); // 499.5
    expect(lineCents(d('0.5'), 333)).toBe(167); // 166.5
    expect(lineCents(d('2'), 250)).toBe(500);
    expect(lineCents(d('0.001'), 100)).toBe(0);
  });
});

/** Real controller, service and permission rules; the account (id 7) comes from headers. */
describe('Purchase history and ranking routes (HTTP)', () => {
  let app: INestApplication<App>;
  let parity = true;
  const prisma = {
    purchase: { findMany: jest.fn() },
    $queryRaw: jest.fn(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [PurchaseHistoryController],
      providers: [
        PurchaseHistoryService,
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
  });

  const get = (path: string, role = 'NONE') =>
    request(app.getHttpServer()).get(path).set('x-role', role);

  const line = (
    deliveryId: number,
    networkId: number,
    quantity: string,
    productId: number,
    priceCents: number,
  ) => ({
    quantity: d(quantity),
    product: {
      id: productId,
      name: `Produit ${productId}`,
      unit: 'kg',
      priceCents,
      delivery: {
        id: deliveryId,
        name: `Commande ${deliveryId}`,
        state: 'FROZEN',
        distributionDate: new Date('2026-12-18'),
        network: { id: networkId, name: `Réseau ${networkId}` },
      },
    },
  });

  it('is hidden like an unknown route while the parity flag is off, and asks for a session', async () => {
    parity = false;
    await get('/purchase/history').expect(404);
    parity = true;
    await request(app.getHttpServer()).get('/ranking/me').expect(403);
  });

  describe('GET /purchase/history (C9)', () => {
    it('groups the purchases of the caller by network then by delivery, with totals', async () => {
      prisma.purchase.findMany.mockResolvedValue([
        line(9, 1, '1.5', 21, 333),
        line(9, 1, '2', 22, 250),
        line(5, 2, '3', 11, 100),
      ]);
      const res = await get('/purchase/history').expect(200);
      // The newest delivery (highest id) comes first: the order is the one asked of the database.
      expect(prisma.purchase.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [
            { product: { delivery: { id: 'desc' } } },
            { product: { position: 'asc' } },
            { product: { id: 'asc' } },
          ],
        }),
      );
      expect(res.body).toEqual({
        totalCents: 500 + 500 + 300,
        networks: [
          {
            id: 1,
            name: 'Réseau 1',
            totalCents: 1000,
            deliveries: [
              {
                id: 9,
                name: 'Commande 9',
                state: 'FROZEN',
                distributionDate: '2026-12-18',
                totalCents: 1000,
                items: [
                  {
                    productId: 21,
                    name: 'Produit 21',
                    unit: 'kg',
                    priceCents: 333,
                    quantity: '1.500',
                    totalCents: 500,
                  },
                  {
                    productId: 22,
                    name: 'Produit 22',
                    unit: 'kg',
                    priceCents: 250,
                    quantity: '2.000',
                    totalCents: 500,
                  },
                ],
              },
            ],
          },
          expect.objectContaining({ id: 2, totalCents: 300 }),
        ],
      });
    });

    it('reads only the purchases of the caller, and none of a delivery in preparation', async () => {
      prisma.purchase.findMany.mockResolvedValue([]);
      const res = await get('/purchase/history').expect(200);
      expect(res.body).toEqual({ networks: [], totalCents: 0 });
      expect(prisma.purchase.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            userId: 7,
            product: { delivery: { state: { not: 'PREPARATION' } } },
          },
        }),
      );
    });
  });

  describe('GET /ranking/me (C10)', () => {
    it('gives the rank and the total of the caller, as numbers', async () => {
      prisma.$queryRaw.mockResolvedValue([
        { rank: BigInt(3), total: BigInt(4200) },
      ]);
      const res = await get('/ranking/me').expect(200);
      expect(res.body).toEqual({ rank: 3, totalCents: 4200 });
      // The SQL itself is checked on a real database, not here: only the parameters are.
      const [, ...values] = prisma.$queryRaw.mock.calls[0] as unknown[];
      expect(values).toContain(7);
      expect(JSON.stringify(values)).toContain("'FROZEN', 'TERMINATED'");
    });

    it('gives no rank to an account with nothing counted', async () => {
      prisma.$queryRaw.mockResolvedValue([]);
      const res = await get('/ranking/me').expect(200);
      expect(res.body).toEqual({ rank: null, totalCents: 0 });
    });
  });

  describe('GET /ranking (A8)', () => {
    it('gives the national admin a page of buyers, best first', async () => {
      prisma.$queryRaw.mockResolvedValue([
        {
          rank: BigInt(1),
          userId: 3,
          firstName: 'Ana',
          lastName: 'Roy',
          total: BigInt(9000),
          count: BigInt(120),
        },
      ]);
      const res = await get('/ranking?page=2', 'NATIONAL_ADMIN').expect(200);
      expect(res.body).toEqual({
        items: [
          {
            rank: 1,
            userId: 3,
            firstName: 'Ana',
            lastName: 'Roy',
            totalCents: 9000,
          },
        ],
        total: 120,
        pageSize: 50,
      });
      // The limit, then the offset of page 2.
      const [, ...values] = prisma.$queryRaw.mock.calls[0] as unknown[];
      expect(values.slice(-2)).toEqual([50, 50]);
    });

    it('still gives the count for a page beyond the end', async () => {
      prisma.$queryRaw
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ count: BigInt(4) }]);
      const res = await get('/ranking?page=9', 'NATIONAL_ADMIN').expect(200);
      expect(res.body).toEqual({ items: [], total: 4, pageSize: 50 });
    });

    it('answers 403 to everybody else, without reading the amounts, and 400 for a bad page', async () => {
      await get('/ranking', 'NONE').expect(403);
      await get('/ranking', 'REGIONAL_ADMIN').expect(403);
      expect(prisma.$queryRaw).not.toHaveBeenCalled();
      await get('/ranking?page=0', 'NATIONAL_ADMIN').expect(400);
      await get('/ranking?page=10001', 'NATIONAL_ADMIN').expect(400);
      await get('/ranking?page=abc', 'NATIONAL_ADMIN').expect(400);
    });
  });
});
