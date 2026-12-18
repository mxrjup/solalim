import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { setupApp } from '../app.setup';
import type { AuthRequest, AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { WriteRightsGuard } from '../auth/write-rights.guard';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UserController } from './user.controller';
import { UserService } from './user.service';

/** Real controller, services and write guard; the account comes from a header. */
type Body = {
  temporaryPassword: string;
  user: object;
  items: unknown[];
  message: string[];
  code: string;
};
type Created = {
  data: {
    email: string;
    mustChangePassword: boolean;
    passwordHash: string;
    regions: { create: unknown[] };
    memberships: { create: unknown[] };
  };
};
type Listed = {
  where: { globalRole: string; memberships: { some: unknown } };
  skip: number;
};
/** The first argument of the first call of a mock. */
const arg = <T>(fn: jest.Mock): T => (fn.mock.calls as unknown[][])[0][0] as T;

describe('User routes (HTTP, real guards)', () => {
  let app: INestApplication<App>;
  const row = {
    id: 12,
    email: 'ref@example.org',
    firstName: 'Réf',
    lastName: 'Érent',
    globalRole: 'NONE',
    active: true,
    mustChangePassword: true,
    temporaryPasswordExpiresAt: new Date('2027-01-08T10:00:00Z'),
    lastLoginAt: null,
    createdAt: new Date('2027-01-01T10:00:00Z'),
    passwordHash: 'scrypt$secret',
    regions: [],
    memberships: [],
  };
  const prisma = {
    user: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
    },
    region: { count: jest.fn() },
    network: { count: jest.fn() },
    journalEntry: { create: jest.fn() },
    $transaction: jest.fn(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [UserController],
      providers: [
        UserService,
        PermissionService,
        { provide: PrismaService, useValue: prisma },
        {
          // Stands for the session guard: no header = no session.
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
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation((work: (tx: unknown) => unknown) =>
      work(prisma),
    );
    prisma.user.findMany.mockResolvedValue([row]);
    prisma.user.findFirst.mockResolvedValue(row);
    prisma.user.count.mockResolvedValue(1);
    prisma.user.create.mockResolvedValue(row);
    prisma.region.count.mockResolvedValue(1);
    prisma.network.count.mockResolvedValue(1);
  });

  const http = () => request(app.getHttpServer());
  const get = (path: string, role: string) =>
    http().get(path).set('x-role', role);
  const post = (role: string, body: object) =>
    http().post('/user').set('x-role', role).send(body);
  const base = {
    email: ' Ref@Example.org ',
    firstName: 'Réf',
    lastName: 'Érent',
  };

  it('refuses an account that does not manage accounts, on every route', async () => {
    await get('/user/page/1', 'NONE').expect(403);
    await get('/user/12', 'NONE').expect(403);
    await post('NONE', { ...base, referentNetworkIds: [1] }).expect(403);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('lists every account for a national admin and a page of the contract shape', async () => {
    const res = await get('/user/page/1', 'NATIONAL_ADMIN').expect(200);
    const body = res.body as Body;
    expect(arg<Listed>(prisma.user.findMany).where).toEqual({});
    expect(body).toEqual({
      items: [expect.objectContaining({ id: 12, active: true })],
      total: 1,
      pageSize: 10,
    });
    expect(JSON.stringify(body)).not.toMatch(/scrypt|passwordHash/);
  });

  it('limits a regional admin to the referents of their regions', async () => {
    await get('/user/page/2', 'REGIONAL_ADMIN').expect(200);
    const { where, skip } = arg<Listed>(prisma.user.findMany);
    expect(skip).toBe(10);
    expect(where.globalRole).toBe('NONE');
    expect(where.memberships.some).toEqual({
      isReferent: true,
      validUntil: null,
    });
  });

  it('answers 404 for an account outside the perimeter', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    await get('/user/12', 'REGIONAL_ADMIN').expect(404);
    await get('/user/0', 'NATIONAL_ADMIN').expect(400);
    await get('/user/page/0', 'NATIONAL_ADMIN').expect(400);
  });

  it('creates an account: temporary password sent once, never stored in clear or journaled', async () => {
    const res = await post('NATIONAL_ADMIN', {
      ...base,
      globalRole: 'REGIONAL_ADMIN',
      regionIds: [3, 3],
    }).expect(201);
    const body = res.body as Body;
    expect(body.temporaryPassword).toMatch(/^[a-zA-Z0-9]{16}$/);
    expect(JSON.stringify(body.user)).not.toMatch(/scrypt|passwordHash/);
    const { data } = arg<Created>(prisma.user.create);
    expect(data.email).toBe('ref@example.org');
    expect(data.mustChangePassword).toBe(true);
    expect(data.passwordHash).toMatch(/^scrypt\$/);
    expect(data.passwordHash).not.toContain(body.temporaryPassword);
    expect(data.regions.create).toEqual([{ regionId: 3 }]);
    expect(prisma.journalEntry.create).toHaveBeenCalledWith({
      data: {
        action: 'USER_CREATED',
        authorId: 7,
        targetType: 'User',
        targetId: 12,
        details: { globalRole: 'REGIONAL_ADMIN' },
      },
    });
    expect(JSON.stringify(prisma.journalEntry.create.mock.calls)).not.toContain(
      body.temporaryPassword,
    );
  });

  it('checks the role and the regions together', async () => {
    const bad = (extra: object) =>
      post('NATIONAL_ADMIN', { ...base, ...extra }).expect(400);
    expect(
      ((await bad({ globalRole: 'REGIONAL_ADMIN' })).body as Body).message,
    ).toEqual(['regionIds should not be empty for a regional admin']);
    expect(((await bad({ regionIds: [3] })).body as Body).message).toEqual([
      'regionIds must be empty unless the role is regional admin',
    ]);
    prisma.region.count.mockResolvedValue(0);
    await bad({ globalRole: 'REGIONAL_ADMIN', regionIds: [999] });
    await bad({ globalRole: 'BOSS' });
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('lets a regional admin create a referent of their networks only', async () => {
    await post('REGIONAL_ADMIN', {
      ...base,
      globalRole: 'NATIONAL_ADMIN',
    }).expect(403);
    await post('REGIONAL_ADMIN', {
      ...base,
      globalRole: 'REGIONAL_ADMIN',
      regionIds: [3],
    }).expect(403);
    expect(
      ((await post('REGIONAL_ADMIN', base).expect(400)).body as Body).message,
    ).toEqual(['referentNetworkIds should not be empty']);
    // Unknown or outside their regions: the same 403, nothing tells which.
    prisma.network.count.mockResolvedValueOnce(1);
    await post('REGIONAL_ADMIN', {
      ...base,
      referentNetworkIds: [1, 2],
    }).expect(403);
    expect(prisma.user.create).not.toHaveBeenCalled();
    await post('REGIONAL_ADMIN', { ...base, referentNetworkIds: [1] }).expect(
      201,
    );
    expect(arg<Created>(prisma.user.create).data.memberships.create).toEqual([
      { networkId: 1, isReferent: true },
    ]);
  });

  it('lets a national admin create a national admin and referents of any network', async () => {
    await post('NATIONAL_ADMIN', {
      ...base,
      globalRole: 'NATIONAL_ADMIN',
    }).expect(201);
    await post('NATIONAL_ADMIN', {
      ...base,
      referentNetworkIds: [4, 4],
    }).expect(201);
    expect(
      (prisma.user.create.mock.calls as unknown[][]).map(
        ([call]) => (call as Created).data.memberships.create,
      ),
    ).toEqual([[], [{ networkId: 4, isReferent: true }]]);
  });

  it('answers 400 for an unknown network and 409 EMAIL_TAKEN for a known address', async () => {
    prisma.network.count.mockResolvedValueOnce(0);
    await post('NATIONAL_ADMIN', { ...base, referentNetworkIds: [99] }).expect(
      400,
    );
    prisma.user.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: 'x',
      }),
    );
    const res = await post('NATIONAL_ADMIN', base).expect(409);
    expect((res.body as Body).code).toBe('EMAIL_TAKEN');
    expect(prisma.journalEntry.create).not.toHaveBeenCalled();
  });
});
