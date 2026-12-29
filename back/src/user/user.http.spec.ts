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
import { noStore } from '../auth/no-store.middleware';
import { ImagePurgeService } from '../minio/image-purge.service';
import { UserController } from './user.controller';
import { UserModule } from './user.module';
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
/** The first argument of the n-th call of a mock. */
const nth = <T>(fn: jest.Mock, n: number): T =>
  (fn.mock.calls as unknown[][])[n][0] as T;

describe('User routes (HTTP, real guards)', () => {
  let app: INestApplication<App>;
  const row = {
    id: 12,
    email: 'ref@example.org',
    firstName: 'Réf',
    lastName: 'Érent',
    phone: '06 12 34 56 78',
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
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
    },
    region: { count: jest.fn() },
    network: { count: jest.fn() },
    journalEntry: { create: jest.fn(), updateMany: jest.fn() },
    regionAdmin: { deleteMany: jest.fn(), createMany: jest.fn() },
    networkMembership: {
      findMany: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    },
    session: { deleteMany: jest.fn() },
    producerProfile: { findUnique: jest.fn() },
    $transaction: jest.fn(),
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn(),
  };

  const images = { removeIfOrphan: jest.fn() };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [UserController],
      providers: [
        UserService,
        PermissionService,
        { provide: PrismaService, useValue: prisma },
        { provide: ImagePurgeService, useValue: images },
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
    // The address under the lock: the one of the account.
    prisma.$queryRaw.mockResolvedValue([{ email: row.email }]);
    prisma.user.findMany.mockResolvedValue([row]);
    prisma.user.findFirst.mockResolvedValue(row);
    prisma.user.count.mockResolvedValue(1);
    prisma.user.create.mockResolvedValue(row);
    prisma.user.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.findUniqueOrThrow.mockResolvedValue(row);
    prisma.networkMembership.findMany.mockResolvedValue([]);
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

  it('sends no-store on every /user and /account route: the answers hold passwords', () => {
    const forRoutes = jest.fn();
    const consumer = { apply: jest.fn().mockReturnValue({ forRoutes }) };
    new UserModule().configure(consumer);
    expect(consumer.apply).toHaveBeenCalledWith(noStore);
    expect(forRoutes).toHaveBeenCalledWith('user', 'account');
  });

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
      items: [
        expect.objectContaining({
          id: 12,
          active: true,
          phone: '06 12 34 56 78',
        }),
      ],
      total: 1,
      pageSize: 10,
    });
    expect(JSON.stringify(body)).not.toMatch(/scrypt|passwordHash/);
  });

  describe('search (?q=)', () => {
    const names = (...rows: [number, string, string, string][]) =>
      rows.map(([id, firstName, lastName, email]) => ({
        id,
        firstName,
        lastName,
        email,
      }));

    it('finds every word in the names and the address, ignoring case and accents, and counts the matches', async () => {
      prisma.user.findMany
        .mockResolvedValueOnce(
          names(
            [1, 'Zoé', 'Martin', 'zoe@example.org'],
            [2, 'Éric', 'Durand', 'eric@example.org'],
            [3, 'Zoé', 'Durand', 'zd@example.org'],
          ),
        )
        .mockResolvedValueOnce([{ ...row, id: 3 }]);
      const res = await get(
        '/user/page/1?q=%20ZOE%20durand%20',
        'REGIONAL_ADMIN',
      ).expect(200);
      expect(res.body).toEqual({
        items: [expect.objectContaining({ id: 3 })],
        total: 1,
        pageSize: 10,
      });
      // The names are read in the perimeter of the caller, the page is read there again.
      const list = nth<{ where: { globalRole: string } }>(
        prisma.user.findMany,
        0,
      );
      const page = nth<{
        where: { AND: [{ id: { in: number[] } }, { globalRole: string }] };
      }>(prisma.user.findMany, 1);
      expect(list.where.globalRole).toBe('NONE');
      expect(page.where.AND[0]).toEqual({ id: { in: [3] } });
      expect(page.where.AND[1].globalRole).toBe('NONE');
    });

    it('pages the matches and reads nothing more when none matches', async () => {
      const many = names(
        ...Array.from(
          { length: 12 },
          (_, i): [number, string, string, string] => [
            i + 1,
            'Zoé',
            `N${i}`,
            `z${i}@example.org`,
          ],
        ),
      );
      prisma.user.findMany
        .mockResolvedValueOnce(many)
        .mockResolvedValueOnce([row]);
      const res = await get('/user/page/2?q=zoe', 'NATIONAL_ADMIN').expect(200);
      expect((res.body as { total: number }).total).toBe(12);
      expect(
        nth<{ where: object }>(prisma.user.findMany, 1).where,
      ).toMatchObject({
        AND: [{ id: { in: [11, 12] } }, {}],
      });

      jest.clearAllMocks();
      prisma.user.findMany.mockResolvedValueOnce(many);
      const none = await get('/user/page/1?q=inconnu', 'NATIONAL_ADMIN').expect(
        200,
      );
      expect(none.body).toEqual({ items: [], total: 0, pageSize: 10 });
      expect(prisma.user.findMany).toHaveBeenCalledTimes(1);
    });

    it('treats a blank search as no search and refuses a text over 100 characters', async () => {
      await get('/user/page/1?q=%20%20', 'NATIONAL_ADMIN').expect(200);
      expect(prisma.user.findMany).toHaveBeenCalledTimes(1);
      const { skip } = arg<{ skip: number }>(prisma.user.findMany);
      expect(skip).toBe(0);
      await get(`/user/page/1?q=${'x'.repeat(101)}`, 'NATIONAL_ADMIN').expect(
        400,
      );
    });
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

  it('gives a regional admin an account of their perimeter, looked up with their scope', async () => {
    const res = await get('/user/12', 'REGIONAL_ADMIN').expect(200);
    expect((res.body as { id: number }).id).toBe(12);
    const where = arg<{ where: { AND: unknown[] } }>(prisma.user.findFirst)
      .where.AND;
    expect(where[0]).toEqual({ id: 12 });
    expect(where).toHaveLength(2);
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
        details: {
          globalRole: 'REGIONAL_ADMIN',
          regions: 1,
          referentNetworks: 0,
        },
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

  describe('PUT /user/:id', () => {
    const put = (role: string, body: object, id = 12) =>
      http().put(`/user/${id}`).set('x-role', role).send(body);
    const target = { ...row, regions: [{ regionId: 3 }] };
    beforeEach(() => {
      prisma.user.findFirst.mockResolvedValue(target);
      prisma.user.update.mockResolvedValue(row);
    });

    it('looks for the account in the perimeter and touches only the networks of the perimeter', async () => {
      await put('REGIONAL_ADMIN', { referentNetworkIds: [1] }).expect(200);
      const managed = {
        commune: { region: { admins: { some: { userId: 7 } } } },
      };
      expect(
        arg<{ where: { AND: unknown[] } }>(prisma.user.findFirst).where.AND[0],
      ).toEqual({ id: 12 });
      expect(
        arg<{ where: { AND: { globalRole: string }[] } }>(prisma.user.findFirst)
          .where.AND[1].globalRole,
      ).toBe('NONE');
      expect(
        arg<{ where: { network: unknown } }>(prisma.networkMembership.findMany)
          .where.network,
      ).toEqual(managed);
    });

    it('refuses null and unknown fields with 400', async () => {
      await put('REGIONAL_ADMIN', { email: null }).expect(400);
      await put('REGIONAL_ADMIN', { firstName: null }).expect(400);
      await put('NATIONAL_ADMIN', { regionIds: null }).expect(400);
      await put('NATIONAL_ADMIN', { globalRole: null }).expect(400);
      await put('NATIONAL_ADMIN', { referentNetworkIds: null }).expect(400);
      await put('NATIONAL_ADMIN', { passwordHash: 'x' }).expect(400);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('refuses an account without right and answers 404 outside the perimeter', async () => {
      await put('NONE', { firstName: 'X' }).expect(403);
      prisma.user.findFirst.mockResolvedValue(null);
      await put('REGIONAL_ADMIN', { firstName: 'X' }).expect(404);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('changes the names, journals it, and leaves roles and regions alone', async () => {
      await put('REGIONAL_ADMIN', { firstName: ' Zoé ' }).expect(200);
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 12, globalRole: 'NONE' },
        data: {
          email: undefined,
          firstName: 'Zoé',
          lastName: undefined,
          globalRole: undefined,
        },
      });
      expect(prisma.regionAdmin.deleteMany).not.toHaveBeenCalled();
      expect(prisma.session.deleteMany).not.toHaveBeenCalled();
      expect(prisma.journalEntry.create).toHaveBeenCalledWith({
        data: {
          action: 'USER_UPDATED',
          authorId: 7,
          targetType: 'User',
          targetId: 12,
          details: { changed: ['firstName'] },
        },
      });
    });

    it('reads and changes the phone like PATCH /account, and journals only the field name', async () => {
      await put('REGIONAL_ADMIN', { phone: ' 04 67 00 00 00 ' }).expect(200);
      expect(
        arg<{ data: { phone: string } }>(prisma.user.update).data.phone,
      ).toBe('04 67 00 00 00');
      expect(prisma.journalEntry.create).toHaveBeenCalledWith({
        data: {
          action: 'USER_UPDATED',
          authorId: 7,
          targetType: 'User',
          targetId: 12,
          details: { changed: ['phone'] },
        },
      });
      // The same number: no line. null and "" remove it.
      jest.clearAllMocks();
      await put('REGIONAL_ADMIN', { phone: '06 12 34 56 78' }).expect(200);
      expect(prisma.journalEntry.create).not.toHaveBeenCalled();
      for (const phone of [null, '']) {
        jest.clearAllMocks();
        await put('NATIONAL_ADMIN', { phone }).expect(200);
        expect(
          arg<{ data: { phone: null } }>(prisma.user.update).data.phone,
        ).toBeNull();
      }
      jest.clearAllMocks();
      await put('NATIONAL_ADMIN', { phone: 'abc' }).expect(400);
      await put('NATIONAL_ADMIN', { phone: '1'.repeat(21) }).expect(400);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('writes no journal line for an update that changes nothing', async () => {
      await put('REGIONAL_ADMIN', {}).expect(200);
      expect(prisma.journalEntry.create).not.toHaveBeenCalled();
    });

    it('answers 409 SELF_ACTION when a national admin changes their own regions', async () => {
      prisma.user.findFirst.mockResolvedValue({
        ...target,
        id: 7,
        globalRole: 'REGIONAL_ADMIN',
        regions: [{ regionId: 3 }],
      });
      const res = await put('NATIONAL_ADMIN', { regionIds: [4] }, 7).expect(
        409,
      );
      expect((res.body as Body).code).toBe('SELF_ACTION');
    });

    it('answers 400 when a region or a network is deleted during the write', async () => {
      prisma.user.update.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('fk', {
          code: 'P2003',
          clientVersion: 'test',
        }),
      );
      await put('NATIONAL_ADMIN', { firstName: 'Zoé' }).expect(400);
    });

    it('answers 400 for unknown regions or networks, 404 if the account vanishes, never 500', async () => {
      prisma.region.count.mockResolvedValue(0);
      await put('NATIONAL_ADMIN', {
        globalRole: 'REGIONAL_ADMIN',
        regionIds: [99],
      }).expect(400);
      prisma.network.count.mockResolvedValue(0);
      await put('NATIONAL_ADMIN', { referentNetworkIds: [99] }).expect(400);
      prisma.network.count.mockResolvedValue(1);
      prisma.user.update.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('gone', {
          code: 'P2025',
          clientVersion: 'test',
        }),
      );
      prisma.user.count.mockResolvedValueOnce(0);
      await put('REGIONAL_ADMIN', { firstName: 'Zoé' }).expect(404);
    });

    it('answers 409 and writes nothing when the role changed meanwhile (#460)', async () => {
      // No row with the role that was read, but the account is still there.
      prisma.user.update.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('not found', {
          code: 'P2025',
          clientVersion: 'test',
        }),
      );
      const res = await put('REGIONAL_ADMIN', {
        email: 'mine@example.org',
      }).expect(409);
      expect((res.body as Body).code).toBe('CONCURRENT_CHANGE');
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 12, globalRole: 'NONE' } }),
      );
      expect(prisma.session.deleteMany).not.toHaveBeenCalled();
      expect(prisma.journalEntry.create).not.toHaveBeenCalled();
    });

    it('keeps the role and the regions to a national admin: 403, and 200 for an unchanged value', async () => {
      await put('REGIONAL_ADMIN', { globalRole: 'NATIONAL_ADMIN' }).expect(403);
      await put('REGIONAL_ADMIN', { regionIds: [4] }).expect(403);
      await put('REGIONAL_ADMIN', { globalRole: 'NONE' }).expect(200);
    });

    it('answers 409 SELF_ACTION when a national admin changes their own role or regions', async () => {
      prisma.user.findFirst.mockResolvedValue({
        ...target,
        id: 7,
        globalRole: 'NATIONAL_ADMIN',
        regions: [],
      });
      const res = await put('NATIONAL_ADMIN', { globalRole: 'NONE' }, 7).expect(
        409,
      );
      expect((res.body as Body).code).toBe('SELF_ACTION');
      await put('NATIONAL_ADMIN', { firstName: 'Moi' }, 7).expect(200);
    });

    it('does not demote the last national admin, and writes the role only when it changes', async () => {
      prisma.user.findFirst.mockResolvedValue({
        ...target,
        globalRole: 'NATIONAL_ADMIN',
        regions: [],
      });
      prisma.user.count.mockResolvedValue(0);
      const res = await put('NATIONAL_ADMIN', { globalRole: 'NONE' }).expect(
        409,
      );
      expect((res.body as Body).code).toBe('LAST_NATIONAL_ADMIN');
      prisma.user.count.mockResolvedValue(1);
      await put('NATIONAL_ADMIN', { globalRole: 'NONE' }).expect(200);
      await put('NATIONAL_ADMIN', { firstName: 'Zoé' }).expect(200);
      const writes = (prisma.user.update.mock.calls as unknown[][]).map(
        ([call]) => (call as { data: { globalRole?: string } }).data.globalRole,
      );
      expect(writes).toEqual(['NONE', undefined]);
    });

    it('replaces the regions of a regional admin and clears them when the role goes', async () => {
      prisma.user.findFirst.mockResolvedValue({
        ...target,
        globalRole: 'REGIONAL_ADMIN',
      });
      prisma.region.count.mockResolvedValueOnce(2);
      await put('NATIONAL_ADMIN', { regionIds: [4, 5] }).expect(200);
      expect(prisma.regionAdmin.deleteMany).toHaveBeenCalledWith({
        where: { userId: 12 },
      });
      expect(prisma.regionAdmin.createMany).toHaveBeenCalledWith({
        data: [
          { userId: 12, regionId: 4 },
          { userId: 12, regionId: 5 },
        ],
      });
      prisma.regionAdmin.createMany.mockClear();
      await put('NATIONAL_ADMIN', { globalRole: 'NONE' }).expect(200);
      expect(prisma.regionAdmin.createMany).toHaveBeenCalledWith({ data: [] });
    });

    it('checks the role and the regions together', async () => {
      const bad = async (body: object) =>
        ((await put('NATIONAL_ADMIN', body).expect(400)).body as Body).message;
      expect(
        await bad({ globalRole: 'REGIONAL_ADMIN', regionIds: [] }),
      ).toEqual(['regionIds should not be empty for a regional admin']);
      expect(await bad({ regionIds: [4] })).toEqual([
        'regionIds must be empty unless the role is regional admin',
      ]);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('replaces the referent networks with history: close the row, open another', async () => {
      const at = new Date('2027-01-01T00:00:00Z');
      const member = (id: number, networkId: number, roles: object) => ({
        id,
        networkId,
        isBuyer: false,
        isCandidate: false,
        isProducer: false,
        isReferent: false,
        isRegulator: false,
        validFrom: at,
        ...roles,
      });
      prisma.networkMembership.findMany.mockResolvedValue([
        member(1, 1, { isReferent: true, isBuyer: true }), // leaves: stays buyer
        member(2, 2, { isBuyer: true }), // becomes referent too
        member(4, 4, { isReferent: true }), // leaves: no role left, row only closed
      ]);
      prisma.network.count.mockResolvedValueOnce(2);
      await put('NATIONAL_ADMIN', { referentNetworkIds: [2, 3, 3] }).expect(
        200,
      );
      const closed = (
        prisma.networkMembership.update.mock.calls as unknown[][]
      ).map(([call]) => (call as { where: { id: number } }).where.id);
      expect(closed.sort()).toEqual([1, 2, 4]);
      const opened = (
        prisma.networkMembership.create.mock.calls as unknown[][]
      ).map(([call]) => (call as { data: object }).data);
      expect(opened).toEqual([
        expect.objectContaining({
          networkId: 2,
          isBuyer: true,
          isReferent: true,
        }),
        expect.objectContaining({
          networkId: 3,
          isBuyer: false,
          isReferent: true,
        }),
        expect.objectContaining({
          networkId: 1,
          isBuyer: true,
          isReferent: false,
        }),
      ]);
    });

    it('keeps the sub-group of a regulator when the row is reopened', async () => {
      const at = new Date('2027-01-01T00:00:00Z');
      prisma.networkMembership.findMany.mockResolvedValue([
        {
          id: 1,
          networkId: 2,
          isBuyer: false,
          isCandidate: false,
          isProducer: false,
          isReferent: false,
          isRegulator: true,
          subgroupId: 5,
          validFrom: at,
        },
      ]);
      prisma.network.count.mockResolvedValueOnce(1);
      await put('NATIONAL_ADMIN', { referentNetworkIds: [2] }).expect(200);
      const opened = (
        prisma.networkMembership.create.mock.calls as unknown[][]
      ).map(([call]) => (call as { data: object }).data);
      expect(opened).toEqual([
        expect.objectContaining({
          isReferent: true,
          isRegulator: true,
          subgroupId: 5,
        }),
      ]);
    });

    it('keeps the sub-group of a regulator who stops being referent, and null stays null', async () => {
      const at = new Date('2027-01-01T00:00:00Z');
      const row = (
        id: number,
        networkId: number,
        subgroupId: number | null,
      ) => ({
        id,
        networkId,
        isBuyer: false,
        isCandidate: false,
        isProducer: false,
        isReferent: true,
        isRegulator: true,
        subgroupId,
        validFrom: at,
      });
      prisma.networkMembership.findMany.mockResolvedValue([
        row(1, 2, 5),
        row(2, 3, null),
      ]);
      prisma.network.count.mockResolvedValueOnce(1);
      await put('NATIONAL_ADMIN', { referentNetworkIds: [4] }).expect(200);
      const opened = (
        prisma.networkMembership.create.mock.calls as unknown[][]
      ).map(([call]) => (call as { data: object }).data);
      expect(opened).toEqual([
        expect.objectContaining({ networkId: 4, subgroupId: null }),
        expect.objectContaining({
          networkId: 2,
          isReferent: false,
          subgroupId: 5,
        }),
        expect.objectContaining({
          networkId: 3,
          isReferent: false,
          subgroupId: null,
        }),
      ]);
    });

    it('asks a regional admin for referent networks of their regions, never an empty list', async () => {
      expect(
        (
          (await put('REGIONAL_ADMIN', { referentNetworkIds: [] }).expect(400))
            .body as Body
        ).message,
      ).toEqual(['referentNetworkIds should not be empty']);
      prisma.network.count.mockResolvedValueOnce(0);
      await put('REGIONAL_ADMIN', { referentNetworkIds: [9] }).expect(403);
      expect(prisma.networkMembership.findMany).not.toHaveBeenCalled();
      await put('REGIONAL_ADMIN', { referentNetworkIds: [1] }).expect(200);
      expect(prisma.networkMembership.findMany).toHaveBeenCalledTimes(1);
    });

    it('answers 409 when two requests open the same membership at once', async () => {
      prisma.networkMembership.create.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('dup', {
          code: 'P2002',
          clientVersion: 'x',
        }),
      );
      const res = await put('NATIONAL_ADMIN', {
        referentNetworkIds: [5],
      }).expect(409);
      expect((res.body as Body).code).toBe('CONCURRENT_CHANGE');
    });

    it('ends the sessions when the address changes, and answers 409 EMAIL_TAKEN for a known one', async () => {
      await put('REGIONAL_ADMIN', { email: 'REF@example.org' }).expect(200);
      expect(prisma.session.deleteMany).not.toHaveBeenCalled(); // same address
      await put('REGIONAL_ADMIN', { email: 'new@example.org' }).expect(200);
      expect(prisma.session.deleteMany).toHaveBeenCalledWith({
        // The support sessions opened by this account end with it (ADR 0005, section 9).
        where: { OR: [{ userId: 12 }, { impersonatorId: 12 }] },
      });
      prisma.user.update.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('dup', {
          code: 'P2002',
          clientVersion: 'x',
        }),
      );
      const res = await put('REGIONAL_ADMIN', {
        email: 'taken@example.org',
      }).expect(409);
      expect((res.body as Body).code).toBe('EMAIL_TAKEN');
    });

    it('does not lock the account when no address is sent (#455)', async () => {
      await put('REGIONAL_ADMIN', { firstName: 'Ada' }).expect(200);
      expect(prisma.$queryRaw).not.toHaveBeenCalled();
      expect(prisma.session.deleteMany).not.toHaveBeenCalled();
    });

    it('ends the sessions when the address changed and came back during the update (#455)', async () => {
      // Read as « ref » before, « other » under the lock: the update writes « ref » again, so it is a change.
      prisma.$queryRaw.mockResolvedValueOnce([{ email: 'other@example.org' }]);
      await put('REGIONAL_ADMIN', { email: 'ref@example.org' }).expect(200);
      expect(prisma.session.deleteMany).toHaveBeenCalledWith({
        where: { OR: [{ userId: 12 }, { impersonatorId: 12 }] },
      });
    });
  });

  describe('deactivate, activate, password reset, delete', () => {
    const post = (role: string, path: string, id = 12) =>
      http().post(`/user/${id}/${path}`).set('x-role', role);
    const del = (role: string, id = 12) =>
      http().delete(`/user/${id}`).set('x-role', role);
    const target = (extra: object = {}) => ({
      ...row,
      deactivatedBy: null,
      ...extra,
    });
    const journaled = () =>
      (prisma.journalEntry.create.mock.calls as unknown[][]).map(
        ([call]) => (call as { data: { action: string } }).data.action,
      );
    beforeEach(() => {
      prisma.user.findFirst.mockResolvedValue(target());
      prisma.user.update.mockResolvedValue(row);
      prisma.user.count.mockResolvedValue(1);
    });

    it('refuses an account without right and answers 404 outside the perimeter', async () => {
      for (const send of [
        (r: string) => post(r, 'deactivate'),
        (r: string) => post(r, 'activate'),
        (r: string) => post(r, 'password-reset'),
        (r: string) => del(r),
      ])
        await send('NONE').expect(403);
      prisma.user.findFirst.mockResolvedValue(null);
      await post('REGIONAL_ADMIN', 'deactivate').expect(404);
      await post('REGIONAL_ADMIN', 'password-reset').expect(404);
      await del('NATIONAL_ADMIN').expect(404);
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(prisma.user.delete).not.toHaveBeenCalled();
    });

    it('deactivates: sessions end, the author is remembered, the journal is written', async () => {
      await post('REGIONAL_ADMIN', 'deactivate').expect(200);
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 12, active: true, globalRole: 'NONE' },
        data: { active: false, deactivatedById: 7 },
      });
      expect(prisma.session.deleteMany).toHaveBeenCalledWith({
        // The support sessions opened by this account end with it (ADR 0005, section 9).
        where: { OR: [{ userId: 12 }, { impersonatorId: 12 }] },
      });
      expect(journaled()).toEqual(['USER_DEACTIVATED']);
    });

    it('answers 409 CONCURRENT_CHANGE when the account was stopped or reactivated meanwhile', async () => {
      prisma.user.updateMany.mockResolvedValue({ count: 0 });
      const res = await post('REGIONAL_ADMIN', 'deactivate').expect(409);
      expect((res.body as Body).code).toBe('CONCURRENT_CHANGE');
      expect(prisma.session.deleteMany).not.toHaveBeenCalled();
      expect(prisma.journalEntry.create).not.toHaveBeenCalled();
    });

    it('lets only a national admin reset the password of a stopped account', async () => {
      prisma.user.findFirst.mockResolvedValue(target({ active: false }));
      await post('REGIONAL_ADMIN', 'password-reset').expect(403);
      await post('NATIONAL_ADMIN', 'password-reset').expect(200);
    });

    it('answers 409 and gives no password when the account changed after it was read', async () => {
      prisma.user.updateMany.mockResolvedValue({ count: 0 });
      const res = await post('REGIONAL_ADMIN', 'password-reset').expect(409);
      expect((res.body as Body).code).toBe('CONCURRENT_CHANGE');
      expect(res.body).not.toHaveProperty('temporaryPassword');
      expect(prisma.session.deleteMany).not.toHaveBeenCalled();
      const stopped = target({
        active: false,
        deactivatedBy: { globalRole: 'REGIONAL_ADMIN' },
      });
      prisma.user.findFirst.mockResolvedValue(stopped);
      await post('REGIONAL_ADMIN', 'activate').expect(409);
    });

    it('answers 404 when the account is deleted meanwhile', async () => {
      prisma.user.delete.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('gone', {
          code: 'P2025',
          clientVersion: 'test',
        }),
      );
      await del('NATIONAL_ADMIN').expect(404);
    });

    it('leaves an account that is already stopped as it is', async () => {
      prisma.user.findFirst.mockResolvedValue(target({ active: false }));
      await post('REGIONAL_ADMIN', 'deactivate').expect(200);
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(prisma.session.deleteMany).not.toHaveBeenCalled();
      expect(prisma.journalEntry.create).not.toHaveBeenCalled();
    });

    it('answers 409 SELF_ACTION for yourself and LAST_NATIONAL_ADMIN for the last one', async () => {
      prisma.user.findFirst.mockResolvedValue(target({ id: 7 }));
      const own = await post('NATIONAL_ADMIN', 'deactivate', 7).expect(409);
      expect((own.body as Body).code).toBe('SELF_ACTION');
      expect(
        (
          (await post('NATIONAL_ADMIN', 'password-reset', 7).expect(409))
            .body as Body
        ).code,
      ).toBe('SELF_ACTION');
      expect(
        ((await del('NATIONAL_ADMIN', 7).expect(409)).body as Body).code,
      ).toBe('SELF_ACTION');
      // Another national admin, who is the only one left (the caller was stopped meanwhile).
      prisma.user.findFirst.mockResolvedValue(
        target({ globalRole: 'NATIONAL_ADMIN' }),
      );
      prisma.user.count.mockResolvedValue(0);
      const last = await post('NATIONAL_ADMIN', 'deactivate').expect(409);
      // The national admins are locked, then the others are counted: active ones, not the target.
      expect(prisma.$executeRaw).toHaveBeenCalled();
      expect(prisma.user.count).toHaveBeenCalledWith({
        where: { globalRole: 'NATIONAL_ADMIN', active: true, id: { not: 12 } },
      });
      expect((last.body as Body).code).toBe('LAST_NATIONAL_ADMIN');
      await del('NATIONAL_ADMIN').expect(409);
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(prisma.user.delete).not.toHaveBeenCalled();
      prisma.user.count.mockResolvedValue(1);
      await post('NATIONAL_ADMIN', 'deactivate').expect(200);
    });

    it('lets a national admin take over an account stopped by a regional admin', async () => {
      prisma.user.findFirst.mockResolvedValue(
        target({
          active: false,
          deactivatedBy: { globalRole: 'REGIONAL_ADMIN' },
        }),
      );
      await post('NATIONAL_ADMIN', 'deactivate').expect(200);
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 12, active: false },
        data: { deactivatedById: 7 },
      });
      expect(journaled()).toEqual(['USER_DEACTIVATED']);
    });

    it('lets a regional admin undo only what a regional admin did', async () => {
      const stopped = (deactivatedBy: object | null) =>
        prisma.user.findFirst.mockResolvedValue(
          target({ active: false, deactivatedBy }),
        );
      stopped({ globalRole: 'NATIONAL_ADMIN' });
      await post('REGIONAL_ADMIN', 'activate').expect(403);
      stopped(null); // the admin who did it was deleted
      await post('REGIONAL_ADMIN', 'activate').expect(403);
      expect(prisma.user.update).not.toHaveBeenCalled();
      await post('NATIONAL_ADMIN', 'activate').expect(200);
      stopped({ globalRole: 'REGIONAL_ADMIN' });
      await post('REGIONAL_ADMIN', 'activate').expect(200);
      expect(prisma.user.updateMany).toHaveBeenLastCalledWith({
        where: { id: 12, active: false, deactivatedById: undefined },
        data: { active: true, deactivatedById: null },
      });
      expect(journaled()).toEqual(['USER_ACTIVATED', 'USER_ACTIVATED']);
    });

    it('resets the password: new temporary password sent once, sessions end', async () => {
      const res = await post('REGIONAL_ADMIN', 'password-reset').expect(200);
      const body = res.body as {
        temporaryPassword: string;
        temporaryPasswordExpiresAt: string;
      };
      expect(body.temporaryPassword).toMatch(/^[a-zA-Z0-9]{16}$/);
      expect(Date.parse(body.temporaryPasswordExpiresAt)).toBeGreaterThan(
        Date.now(),
      );
      const { data } = arg<{
        data: Created['data'] & { temporaryPasswordExpiresAt: Date };
      }>(prisma.user.updateMany);
      expect(data.mustChangePassword).toBe(true);
      expect(data.passwordHash).toMatch(/^scrypt\$/);
      expect(data.passwordHash).not.toContain(body.temporaryPassword);
      expect(prisma.session.deleteMany).toHaveBeenCalledWith({
        // The support sessions opened by this account end with it (ADR 0005, section 9).
        where: { OR: [{ userId: 12 }, { impersonatorId: 12 }] },
      });
      expect(
        JSON.stringify(prisma.journalEntry.create.mock.calls),
      ).not.toContain(body.temporaryPassword);
      expect(journaled()).toEqual(['USER_PASSWORD_RESET']);
    });

    it('removes the image of the producer profile of an erased account (RGPD)', async () => {
      prisma.producerProfile.findUnique.mockResolvedValue({
        imageKey: 'k.png',
      });
      await del('NATIONAL_ADMIN').expect(204);
      expect(images.removeIfOrphan).toHaveBeenCalledWith('k.png');
      expect(prisma.user.delete).toHaveBeenCalled();
    });

    it('does not touch the storage when the erasure fails', async () => {
      prisma.producerProfile.findUnique.mockResolvedValue({
        imageKey: 'k.png',
      });
      prisma.user.findFirst.mockResolvedValue(null);
      await del('NATIONAL_ADMIN').expect(404);
      expect(images.removeIfOrphan).not.toHaveBeenCalled();
    });

    it('deletes for good, national admin only, and erases the details of the journal about the account', async () => {
      await del('REGIONAL_ADMIN').expect(403);
      expect(prisma.user.delete).not.toHaveBeenCalled();
      await del('NATIONAL_ADMIN').expect(204);
      expect(prisma.journalEntry.updateMany).toHaveBeenCalledWith({
        where: { targetType: 'User', targetId: 12 },
        data: { details: Prisma.DbNull },
      });
      expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: 12 } });
      expect(journaled()).toEqual(['USER_DELETED']);
    });
  });
});
