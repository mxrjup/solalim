import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { setupApp } from '../app.setup';
import type { AuthRequest, AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { PrismaService } from '../prisma/prisma.service';
import { DirectoryController } from './directory.controller';
import { DirectoryService } from './directory.service';

/** Real controller, services and validation; the account comes from a header. */
describe('Directory route (HTTP)', () => {
  let app: INestApplication<App>;
  let parity = true;
  const prisma = {
    $queryRaw: jest.fn(),
    network: { findFirst: jest.fn() },
    commune: { count: jest.fn() },
    networkMembership: {
      count: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
  };
  const person = {
    id: 12,
    firstName: 'Léa',
    lastName: 'Martin',
    email: 'lea@example.org',
    phone: '0601020304',
    active: true,
  };
  const row = (flags: object = {}) => ({
    id: 40,
    networkId: 2,
    isBuyer: false,
    isCandidate: false,
    isProducer: false,
    isReferent: false,
    isRegulator: false,
    subgroupId: null,
    validFrom: new Date('2027-01-01T00:00:00Z'),
    validUntil: null,
    user: person,
    ...flags,
  });

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [DirectoryController],
      providers: [
        DirectoryService,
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
    prisma.network.findFirst.mockResolvedValue({ id: 2, communeId: 9 });
    prisma.commune.count.mockResolvedValue(0);
    prisma.$queryRaw.mockResolvedValue([]);
    prisma.networkMembership.count.mockResolvedValue(0);
    prisma.networkMembership.findMany.mockResolvedValue([]);
    prisma.networkMembership.findFirst.mockResolvedValue(null);
  });

  const get = (role: string, query = '') =>
    request(app.getHttpServer())
      .get(`/network/2/directory${query}`)
      .set('x-role', role);
  const where = () =>
    (
      prisma.networkMembership.findMany.mock.calls as [
        { where: Record<string, unknown> },
      ][]
    )[0][0].where;

  it('is hidden like an unknown route while the parity flag is off', async () => {
    parity = false;
    await get('NATIONAL_ADMIN').expect(404);
  });

  it('answers 404 for a network the caller cannot see', async () => {
    prisma.network.findFirst.mockResolvedValue(null);
    await get('NONE').expect(404);
  });

  it('gives a manager every current member with all the roles, and filters by sub-group', async () => {
    prisma.networkMembership.findMany.mockResolvedValue([
      row({ isBuyer: true, isCandidate: true, subgroupId: 5 }),
    ]);
    prisma.$queryRaw.mockResolvedValue([
      { userId: 12, last: new Date('2026-12-20T10:00:00Z') },
    ]);
    const res = await get('NATIONAL_ADMIN', '?subgroupId=5').expect(200);
    expect(res.body).toEqual({
      scope: 'FULL',
      entries: [
        {
          userId: 12,
          firstName: 'Léa',
          lastName: 'Martin',
          email: 'lea@example.org',
          phone: '0601020304',
          active: true,
          roles: ['BUYER', 'CANDIDATE'],
          subgroupId: 5,
          lastPurchaseAt: '2026-12-20T10:00:00.000Z',
        },
      ],
    });
    expect(where()).toEqual({ networkId: 2, validUntil: null, subgroupId: 5 });
  });

  it('refuses a sub-group that is not a number', async () => {
    await get('NATIONAL_ADMIN', '?subgroupId=abc').expect(400);
    await get('NATIONAL_ADMIN', '?subgroupId=0').expect(400);
    expect(prisma.networkMembership.findMany).not.toHaveBeenCalled();
  });

  it('gives a referent the full view', async () => {
    prisma.networkMembership.count.mockResolvedValue(1);
    const res = await get('NONE').expect(200);
    expect(res.body).toMatchObject({ scope: 'FULL' });
    expect(prisma.networkMembership.count).toHaveBeenCalledWith({
      where: { userId: 7, networkId: 2, isReferent: true, validUntil: null },
    });
  });

  it('gives the full view to the regional admin of the region only', async () => {
    prisma.commune.count.mockResolvedValue(1);
    await get('REGIONAL_ADMIN').expect(200, { scope: 'FULL', entries: [] });
    // Another region: back to the member view, and 403 when not a member.
    prisma.commune.count.mockResolvedValue(0);
    await get('REGIONAL_ADMIN').expect(403);
  });

  it('treats a buyer who is also a candidate as a member', async () => {
    prisma.networkMembership.findFirst.mockResolvedValue(
      row({ isBuyer: true, isCandidate: true }),
    );
    await get('NONE').expect(200);
  });

  it('gives an ordinary member only referents, producers and regulators of their sub-group, and hides the other roles', async () => {
    prisma.networkMembership.findFirst.mockResolvedValue(
      row({ isBuyer: true, subgroupId: 5 }),
    );
    prisma.networkMembership.findMany.mockResolvedValue([
      row({ isProducer: true, isBuyer: true }),
      // A producer who regulates another sub-group: the regulator role and that sub-group stay hidden.
      row({ isProducer: true, isRegulator: true, subgroupId: 8 }),
      row({ isRegulator: true, subgroupId: 5 }),
    ]);
    const res = await get('NONE', '?subgroupId=9').expect(200);
    expect(res.body).toMatchObject({
      scope: 'MEMBER',
      entries: [
        { roles: ['PRODUCER'], subgroupId: null, lastPurchaseAt: null },
        { roles: ['PRODUCER'], subgroupId: null, lastPurchaseAt: null },
        { roles: ['REGULATOR'], subgroupId: 5 },
      ],
    });
    // Only the viewer's own current membership in this network decides the view.
    expect(prisma.networkMembership.findFirst).toHaveBeenCalledWith({
      where: { networkId: 2, userId: 7, validUntil: null },
    });
    // The query cannot widen the view; stopped accounts are left out.
    expect(where()).toEqual({
      networkId: 2,
      validUntil: null,
      user: { active: true },
      OR: [
        { isReferent: true },
        { isProducer: true },
        { isRegulator: true, subgroupId: 5 },
      ],
    });
    // Nobody learns when others bought: the purchases are not even read.
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('shows no regulators to a member without sub-group', async () => {
    prisma.networkMembership.findFirst.mockResolvedValue(
      row({ isBuyer: true }),
    );
    await get('NONE').expect(200);
    expect(where()).toMatchObject({
      OR: [{ isReferent: true }, { isProducer: true }],
    });
  });

  it('refuses a candidate and a stranger', async () => {
    await get('NONE').expect(403);
    prisma.networkMembership.findFirst.mockResolvedValue(
      row({ isCandidate: true }),
    );
    await get('NONE').expect(403);
    expect(prisma.networkMembership.findMany).not.toHaveBeenCalled();
  });
});
