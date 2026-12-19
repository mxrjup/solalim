import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { Prisma } from '../../generated/prisma/client';
import { setupApp } from '../app.setup';
import type { AuthRequest, AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { WriteRightsGuard } from '../auth/write-rights.guard';
import { PrismaService } from '../prisma/prisma.service';
import { MemberController } from './member.controller';
import { MemberService } from './member.service';

/** Real controller, services and guards; the account comes from a header. */
describe('Member routes (HTTP, real guards)', () => {
  let app: INestApplication<App>;
  let parity = true;
  const prisma = {
    network: { findFirst: jest.fn() },
    commune: { count: jest.fn() },
    user: { findUnique: jest.fn() },
    networkSubgroup: { count: jest.fn() },
    networkMembership: {
      count: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    journalEntry: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  const at = new Date('2027-01-01T00:00:00Z');
  const person = {
    id: 12,
    firstName: 'Léa',
    lastName: 'Martin',
    email: 'lea@example.org',
    phone: null,
    active: true,
    globalRole: 'NONE',
  };
  const row = (roles: object = {}) => ({
    id: 40,
    userId: 12,
    networkId: 2,
    isBuyer: false,
    isCandidate: false,
    isProducer: false,
    isReferent: false,
    isRegulator: false,
    subgroupId: null,
    validFrom: at,
    validUntil: null,
    user: person,
    ...roles,
  });

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [MemberController],
      providers: [
        MemberService,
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
    prisma.$transaction.mockImplementation((work: (tx: unknown) => unknown) =>
      work(prisma),
    );
    prisma.network.findFirst.mockResolvedValue({ id: 2, communeId: 9 });
    prisma.commune.count.mockResolvedValue(0);
    prisma.networkMembership.count.mockResolvedValue(0);
    prisma.user.findUnique.mockResolvedValue(person);
    prisma.networkSubgroup.count.mockResolvedValue(1);
    prisma.networkMembership.findMany.mockResolvedValue([
      row({ isBuyer: true }),
    ]);
    prisma.networkMembership.findFirst.mockResolvedValue(null);
    prisma.networkMembership.updateMany.mockResolvedValue({ count: 1 });
  });

  const call = (
    method: 'get' | 'put',
    path: string,
    role: string,
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](path)
      .set('x-role', role)
      .set('Origin', 'http://localhost')
      .send(body);
  const put = (role: string, body: object) =>
    call('put', '/network/2/member/12', role, body);
  const journaled = () =>
    (prisma.journalEntry.create.mock.calls as [{ data: object }][]).map(
      ([a]) => a.data,
    );

  it('is hidden like an unknown route while the parity flag is off', async () => {
    parity = false;
    await call('get', '/network/2/member', 'NATIONAL_ADMIN').expect(404);
    await put('NATIONAL_ADMIN', { isBuyer: true }).expect(404);
    expect(prisma.networkMembership.create).not.toHaveBeenCalled();
  });

  it('lists the current members of the network for a national admin', async () => {
    const res = await call('get', '/network/2/member', 'NATIONAL_ADMIN').expect(
      200,
    );
    expect(res.body).toEqual([
      {
        userId: 12,
        firstName: 'Léa',
        lastName: 'Martin',
        email: 'lea@example.org',
        phone: null,
        active: true,
        roles: ['BUYER'],
        subgroupId: null,
        validFrom: '2027-01-01T00:00:00.000Z',
      },
    ]);
    expect(prisma.networkMembership.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { networkId: 2, validUntil: null } }),
    );
  });

  it('refuses an account that does not manage the network, and hides an unseen network', async () => {
    await call('get', '/network/2/member', 'NONE').expect(403);
    await put('REGIONAL_ADMIN', { isBuyer: true }).expect(403);
    expect(prisma.networkMembership.create).not.toHaveBeenCalled();
    prisma.network.findFirst.mockResolvedValue(null);
    await call('get', '/network/2/member', 'NATIONAL_ADMIN').expect(404);
  });

  it('lets a referent of the network manage it', async () => {
    prisma.networkMembership.count.mockResolvedValue(1);
    await call('get', '/network/2/member', 'NONE').expect(200);
  });

  it('closes the current row and opens another, with a journal line without the person in it', async () => {
    prisma.networkMembership.findFirst
      .mockResolvedValueOnce(row({ isBuyer: true }))
      .mockResolvedValueOnce(row({ isBuyer: true, isProducer: true }));
    const res = await put('NATIONAL_ADMIN', { isProducer: true }).expect(200);
    expect(res.body).toMatchObject({
      userId: 12,
      roles: ['BUYER', 'PRODUCER'],
    });
    expect(prisma.networkMembership.updateMany).toHaveBeenCalledWith({
      where: { id: 40, validUntil: null },
      data: { validUntil: expect.any(Date) as Date },
    });
    expect(prisma.networkMembership.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 12,
        networkId: 2,
        isBuyer: true,
        isProducer: true,
        isReferent: false,
        subgroupId: null,
      }) as object,
    });
    expect(journaled()).toEqual([
      {
        action: 'MEMBERSHIP_UPDATED',
        authorId: 7,
        targetType: 'User',
        targetId: 12,
        details: { networkId: 2, changed: ['isProducer'] },
      },
    ]);
  });

  it('writes nothing when nothing changes', async () => {
    prisma.networkMembership.findFirst.mockResolvedValue(
      row({ isBuyer: true }),
    );
    await put('NATIONAL_ADMIN', { isBuyer: true }).expect(200);
    expect(prisma.networkMembership.updateMany).not.toHaveBeenCalled();
    expect(prisma.networkMembership.create).not.toHaveBeenCalled();
    expect(prisma.journalEntry.create).not.toHaveBeenCalled();
  });

  it('ends the membership when every role is off', async () => {
    prisma.networkMembership.findFirst
      .mockResolvedValueOnce(row({ isBuyer: true, subgroupId: 5 }))
      .mockResolvedValueOnce(null);
    const res = await put('NATIONAL_ADMIN', { isBuyer: false }).expect(200);
    expect(res.body).toMatchObject({
      roles: [],
      subgroupId: null,
      validFrom: null,
    });
    expect(prisma.networkMembership.updateMany).toHaveBeenCalledTimes(1);
    expect(prisma.networkMembership.create).not.toHaveBeenCalled();
  });

  it('needs a sub-group of this network for a regulator', async () => {
    const none = await put('NATIONAL_ADMIN', { isRegulator: true }).expect(400);
    expect((none.body as { message: string }).message).toBe(
      'subgroupId is required for a regulator',
    );
    prisma.networkSubgroup.count.mockResolvedValue(0);
    const other = await put('NATIONAL_ADMIN', {
      isRegulator: true,
      subgroupId: 9,
    }).expect(400);
    expect((other.body as { message: string }).message).toBe(
      'subgroupId must be a subgroup of this network',
    );
    expect(prisma.networkMembership.create).not.toHaveBeenCalled();
  });

  it('opens a regulator with their sub-group', async () => {
    prisma.networkMembership.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(row({ isRegulator: true, subgroupId: 5 }));
    const res = await put('NATIONAL_ADMIN', {
      isRegulator: true,
      subgroupId: 5,
    }).expect(200);
    expect(res.body).toMatchObject({ roles: ['REGULATOR'], subgroupId: 5 });
    expect(prisma.networkSubgroup.count).toHaveBeenCalledWith({
      where: { id: 5, networkId: 2 },
    });
    expect(journaled()).toEqual([
      expect.objectContaining({
        details: { networkId: 2, changed: ['isRegulator', 'subgroupId'] },
      }),
    ]);
  });

  it.each([
    [{ isBuyer: 'yes' }],
    [{ isBuyer: null }],
    [{ isRegulator: null }],
    [{ subgroupId: 0 }],
    [{ subgroupId: 'a' }],
    [{ subgroupId: 2 ** 31 }],
    [{ userId: 3 }],
  ])('refuses %j with 400', async (body) => {
    await put('NATIONAL_ADMIN', body).expect(400);
    expect(prisma.networkMembership.create).not.toHaveBeenCalled();
  });

  it('lets a referent act only on a active, non-admin account that is already a member', async () => {
    prisma.networkMembership.count.mockResolvedValue(1); // the caller is referent of the network
    // Not a member yet: 404, and the answer holds no data about the account.
    await put('NONE', { isBuyer: true }).expect(404);
    // An admin account or a stopped one: 403.
    prisma.networkMembership.findFirst.mockResolvedValue(
      row({ isBuyer: true }),
    );
    prisma.user.findUnique.mockResolvedValue({
      ...person,
      globalRole: 'NATIONAL_ADMIN',
    });
    await put('NONE', { isProducer: true }).expect(403);
    prisma.user.findUnique.mockResolvedValue({ ...person, active: false });
    await put('NONE', { isProducer: true }).expect(403);
    expect(prisma.networkMembership.create).not.toHaveBeenCalled();
    // A plain member: allowed.
    prisma.user.findUnique.mockResolvedValue(person);
    prisma.networkMembership.findFirst.mockResolvedValue(
      row({ isBuyer: true }),
    );
    await put('NONE', { isProducer: true }).expect(200);
    expect(prisma.networkMembership.create).toHaveBeenCalledTimes(1);
  });

  it('lets a regional admin of the region manage a member, and leave a sub-group with null', async () => {
    prisma.commune.count.mockResolvedValue(1); // the network is in their region
    prisma.networkMembership.findFirst
      .mockResolvedValueOnce(row({ isBuyer: true, subgroupId: 5 }))
      .mockResolvedValueOnce(row({ isBuyer: true }));
    const res = await put('REGIONAL_ADMIN', { subgroupId: null }).expect(200);
    expect(res.body).toMatchObject({ roles: ['BUYER'], subgroupId: null });
    expect(prisma.networkMembership.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ subgroupId: null }) as object,
    });
    expect(journaled()).toEqual([
      expect.objectContaining({
        details: { networkId: 2, changed: ['subgroupId'] },
      }),
    ]);
  });

  it('moves a member to another sub-group without touching the roles', async () => {
    prisma.networkMembership.findFirst.mockResolvedValue(
      row({ isBuyer: true, subgroupId: 5 }),
    );
    await put('NATIONAL_ADMIN', { subgroupId: 6 }).expect(200);
    expect(prisma.networkMembership.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ isBuyer: true, subgroupId: 6 }) as object,
    });
    expect(journaled()).toEqual([
      expect.objectContaining({
        details: { networkId: 2, changed: ['subgroupId'] },
      }),
    ]);
  });

  it('refuses a regional admin of another region, on read and write', async () => {
    // commune.count and networkMembership.count answer 0: the network is not in their region.
    await call('get', '/network/2/member', 'REGIONAL_ADMIN').expect(403);
    await put('REGIONAL_ADMIN', { isBuyer: true }).expect(403);
    expect(prisma.networkMembership.findMany).not.toHaveBeenCalled();
    expect(prisma.networkMembership.create).not.toHaveBeenCalled();
  });

  it('lets a referent take the referent role from themselves, as the current app does (G13)', async () => {
    prisma.networkMembership.count.mockResolvedValue(1); // referent of the network
    prisma.networkMembership.findFirst.mockResolvedValue(
      row({ isReferent: true, isBuyer: true }),
    );
    await put('NONE', { isReferent: false }).expect(200);
    expect(prisma.networkMembership.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        isReferent: false,
        isBuyer: true,
      }) as object,
    });
  });

  it.each([[{ isBuyer: true }], [{ isCandidate: true }]])(
    'refuses that a non-national account gives itself %j (SELF_ACTION)',
    async (body) => {
      prisma.networkMembership.count.mockResolvedValue(1); // referent of the network
      prisma.networkMembership.findFirst.mockResolvedValue(
        row({ isReferent: true, isBuyer: false, isCandidate: false }),
      );
      const res = await call('put', '/network/2/member/7', 'NONE', body).expect(
        403,
      );
      expect(res.body).toMatchObject({ code: 'SELF_ACTION' });
      expect(prisma.networkMembership.create).not.toHaveBeenCalled();
    },
  );

  it('lets the national admin change their own roles', async () => {
    await call('put', '/network/2/member/7', 'NATIONAL_ADMIN', {
      isBuyer: true,
    }).expect(200);
  });

  it.each([
    ['P2003', 404],
    ['P2025', 404],
    ['P2002', 409],
  ])('maps the database error %s to %i', async (code, status) => {
    prisma.networkMembership.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('x', {
        code,
        clientVersion: 'x',
      }),
    );
    await put('NATIONAL_ADMIN', { isBuyer: true }).expect(status);
  });

  it('answers 409 when the row was closed by another request meanwhile', async () => {
    prisma.networkMembership.findFirst.mockResolvedValue(
      row({ isBuyer: true }),
    );
    prisma.networkMembership.updateMany.mockResolvedValue({ count: 0 });
    const res = await put('NATIONAL_ADMIN', { isBuyer: false }).expect(409);
    expect(res.body).toMatchObject({ code: 'CONCURRENT_CHANGE' });
    expect(prisma.networkMembership.create).not.toHaveBeenCalled();
  });

  it('answers 404 for an unknown account', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await put('NATIONAL_ADMIN', { isBuyer: true }).expect(404);
  });

  it('answers 409 when two requests open the same membership at once', async () => {
    prisma.networkMembership.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: 'x',
      }),
    );
    const res = await put('NATIONAL_ADMIN', { isBuyer: true }).expect(409);
    expect(res.body).toMatchObject({ code: 'CONCURRENT_CHANGE' });
  });
});
