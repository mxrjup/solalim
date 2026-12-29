import { createHash } from 'node:crypto';
import {
  Controller,
  Get,
  Global,
  Post,
  INestApplication,
  Module,
  Req,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { Prisma } from '../../generated/prisma/client';
import { setupApp } from '../app.setup';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthModule } from './auth.module';
import type { AuthRequest } from './auth.types';
import { hashPassword } from './password';
import { Public } from './public.decorator';

const ORIGIN = 'http://localhost';
const PASSWORD = 'correct horse battery';
const sha256 = (text: string) =>
  createHash('sha256').update(text).digest('hex');
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);
const hoursAhead = (h: number) => new Date(Date.now() + h * 3_600_000);

interface UserRow {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  passwordHash: string;
  globalRole: string;
  active: boolean;
  mustChangePassword: boolean;
  temporaryPasswordExpiresAt: Date | null;
  lastLoginAt: Date | null;
  updatedAt?: Date;
}
interface SessionRow {
  id: string;
  userId: number;
  impersonatorId?: number;
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
}
interface ResetRow {
  id: string;
  userId: number;
  createdAt: Date;
  expiresAt: Date;
}
interface JournalRow {
  action: string;
  authorId?: number;
  targetType?: string;
  targetId?: number;
  createdAt?: Date;
}
type Where = Record<string, unknown>;
type Json = Record<string, unknown>;

/** Does the row fit a Prisma `where` (a value, or `lte`, `gte` or `not`; `OR` is a list of wheres)? */
function match(row: object, where: Where): boolean {
  return Object.entries(where).every(([key, want]) => {
    if (key === 'OR') return (want as Where[]).some((w) => match(row, w));
    const value = (row as Json)[key];
    if (typeof want !== 'object' || want === null || want instanceof Date) {
      return value === want;
    }
    const c = want as { lte?: Date; gte?: Date; gt?: Date; not?: unknown };
    if (c.gt) return (value as Date) > c.gt;
    if (c.lte) return (value as Date) <= c.lte;
    if (c.gte) return (value as Date) >= c.gte;
    return value !== c.not;
  });
}

/** In-memory tables with only the Prisma calls the auth code makes. */
function fakePrisma() {
  const db = {
    users: [] as UserRow[],
    sessions: [] as SessionRow[],
    journal: [] as JournalRow[],
    resets: [] as ResetRow[],
    admins: [] as object[],
    memberships: [] as object[],
  };
  const prisma = {
    db,
    user: {
      findUnique: ({ where }: { where: Where }) =>
        Promise.resolve(db.users.find((u) => match(u, where)) ?? null),
      findUniqueOrThrow: ({ where }: { where: Where }) =>
        Promise.resolve(db.users.find((u) => match(u, where))!),
      create: ({
        data,
      }: {
        data: Partial<UserRow> & { sessions?: { create: SessionRow } };
      }) => {
        if (db.users.some((u) => u.email === data.email))
          return Promise.reject(
            new Prisma.PrismaClientKnownRequestError('dup', {
              code: 'P2002',
              clientVersion: 'test',
            }),
          );
        const { sessions, ...fields } = data;
        const row = {
          id: db.users.length + 1,
          globalRole: 'NONE',
          active: true,
          mustChangePassword: false,
          temporaryPasswordExpiresAt: null,
          ...fields,
        } as UserRow;
        db.users.push(row);
        if (sessions)
          db.sessions.push({
            createdAt: new Date(),
            lastSeenAt: new Date(),
            ...sessions.create,
            userId: row.id,
          });
        return Promise.resolve(row);
      },
      updateMany: ({
        where,
        data,
      }: {
        where: Where;
        data: Partial<UserRow>;
      }) => {
        const rows = db.users.filter((u) => match(u, where));
        rows.forEach((row) => Object.assign(row, data));
        return Promise.resolve({ count: rows.length });
      },
      update: ({ where, data }: { where: Where; data: Partial<UserRow> }) =>
        Promise.resolve(
          Object.assign(
            db.users.find((u) => match(u, where))!,
            data,
          ),
        ),
    },
    session: {
      findUnique: ({ where }: { where: Where }) => {
        const s = db.sessions.find((x) => match(x, where));
        return Promise.resolve(
          s
            ? {
                ...s,
                user: db.users.find((u) => u.id === s.userId),
                impersonator: db.users.find((u) => u.id === s.impersonatorId),
              }
            : null,
        );
      },
      create: ({ data }: { data: Partial<SessionRow> }) => {
        const row = {
          createdAt: new Date(),
          lastSeenAt: new Date(),
          ...data,
        } as SessionRow;
        db.sessions.push(row);
        return Promise.resolve(row);
      },
      updateMany: ({
        where,
        data,
      }: {
        where: Where;
        data: Partial<SessionRow>;
      }) => {
        const rows = db.sessions.filter((x) => match(x, where));
        rows.forEach((row) => Object.assign(row, data));
        return Promise.resolve({ count: rows.length });
      },
      deleteMany: ({ where }: { where: Where }) => {
        const gone = db.sessions.filter((s) => match(s, where));
        db.sessions = db.sessions.filter((s) => !gone.includes(s));
        return Promise.resolve({ count: gone.length });
      },
    },
    passwordResetToken: {
      findUnique: ({ where }: { where: Where }) => {
        const r = db.resets.find((x) => match(x, where));
        return Promise.resolve(
          r ? { ...r, user: db.users.find((u) => u.id === r.userId) } : null,
        );
      },
      count: ({ where }: { where: Where }) =>
        Promise.resolve(db.resets.filter((r) => match(r, where)).length),
      create: ({ data }: { data: Partial<ResetRow> }) => {
        db.resets.push({ createdAt: new Date(), ...data } as ResetRow);
        return Promise.resolve();
      },
      deleteMany: ({ where }: { where: Where }) => {
        const gone = db.resets.filter((r) => match(r, where));
        db.resets = db.resets.filter((r) => !gone.includes(r));
        return Promise.resolve({ count: gone.length });
      },
    },
    journalEntry: {
      create: ({ data }: { data: JournalRow }) => {
        db.journal.push({ createdAt: new Date(), ...data });
        return Promise.resolve();
      },
      // Purge of entries older than 12 months (JournalService, at start).
      deleteMany: () => Promise.resolve({ count: 0 }),
      count: ({ where }: { where: Where }) =>
        Promise.resolve(db.journal.filter((j) => match(j, where)).length),
    },
    regionAdmin: { findMany: () => Promise.resolve(db.admins) },
    networkMembership: { findMany: () => Promise.resolve(db.memberships) },
    // The locks: only a real database has them.
    $queryRaw: () => Promise.resolve([]),
    // A list of calls or a function that gets the same tables.
    $transaction: (work: Promise<unknown>[] | ((tx: unknown) => unknown)) =>
      Array.isArray(work) ? Promise.all(work) : work(prisma),
  };
  return prisma;
}

@Controller('demo')
class DemoController {
  @Get('closed')
  closed() {
    return 'closed';
  }

  @Post('write')
  write() {
    return 'written';
  }

  @Public()
  @Get('open')
  open(@Req() req: AuthRequest) {
    return { user: req.user?.email ?? null };
  }
}

describe('Authentication (HTTP)', () => {
  let app: INestApplication<App>;
  let prisma: ReturnType<typeof fakePrisma>;
  let hash: string;
  const mail = {
    send: jest.fn<Promise<boolean>, [{ to: string; text: string }]>(),
    link: (p: string) => `${ORIGIN}${p}`,
  };

  const user = (over: Partial<UserRow> = {}): UserRow => ({
    id: 1,
    email: 'ada@example.fr',
    firstName: 'Ada',
    lastName: 'Lovelace',
    passwordHash: hash,
    globalRole: 'NONE',
    active: true,
    mustChangePassword: false,
    temporaryPasswordExpiresAt: null,
    lastLoginAt: null,
    ...over,
  });
  /** A session of user 1: returns the cookie value to send. */
  const session = (over: Partial<SessionRow> = {}) => {
    const token = `token-${prisma.db.sessions.length}`;
    prisma.db.sessions.push({
      id: sha256(token),
      userId: 1,
      createdAt: new Date(),
      lastSeenAt: new Date(),
      expiresAt: hoursAhead(8),
      ...over,
    });
    return `solalim_sid=${token}`;
  };
  const http = () => request(app.getHttpServer());
  const post = (path: string, cookie?: string) => {
    const r = http().post(path).set('Origin', ORIGIN);
    return cookie ? r.set('Cookie', cookie) : r;
  };

  beforeAll(async () => {
    hash = await hashPassword(PASSWORD);
  });

  /** Starts the app with a fresh fake database; the parity flag (P00) is on unless said otherwise. */
  async function start(parity = true) {
    prisma = fakePrisma();
    @Global()
    @Module({
      providers: [
        { provide: PrismaService, useValue: prisma },
        { provide: MailService, useValue: mail },
      ],
      exports: [PrismaService, MailService],
    })
    class FakePrismaModule {}
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              APP_ORIGIN: ORIGIN,
              COOKIE_SECURE: false,
              FEATURE_PARITE: parity,
            }),
          ],
        }),
        FakePrismaModule,
        AuthModule,
      ],
      controllers: [DemoController],
    }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
  }

  beforeEach(() => {
    mail.send.mockReset().mockResolvedValue(true);
    return start();
  });

  afterEach(() => app.close());

  describe('POST /auth/login', () => {
    it('opens a session: cookie, no-store, no hash, only the hash of the token stored', async () => {
      prisma.db.users.push(user());
      prisma.db.memberships.push({
        networkId: 4,
        network: { name: 'Réseau' },
        isBuyer: true,
        isCandidate: false,
        isProducer: false,
        isReferent: true,
        isRegulator: false,
        subgroupId: 3,
        validFrom: new Date('2026-01-01'),
      });

      const res = await post('/auth/login')
        .send({ email: ' ADA@Example.fr ', password: PASSWORD })
        .expect(200);

      expect(res.body).toEqual({
        id: 1,
        email: 'ada@example.fr',
        firstName: 'Ada',
        lastName: 'Lovelace',
        globalRole: 'NONE',
        mustChangePassword: false,
        impersonatedBy: null,
        regions: [],
        memberships: [
          {
            networkId: 4,
            networkName: 'Réseau',
            roles: ['BUYER', 'REFERENT'],
            subgroupId: 3,
            validFrom: '2026-01-01T00:00:00.000Z',
          },
        ],
      });
      expect(JSON.stringify(res.body)).not.toMatch(/scrypt\$|passwordHash/);
      expect(res.headers['cache-control']).toBe('no-store');
      const cookie = String(res.headers['set-cookie']);
      expect(cookie).toMatch(
        /^solalim_sid=[\w-]{43}; HttpOnly; SameSite=Lax; Path=\/; Max-Age=604800$/,
      );
      const token = /solalim_sid=([^;]+)/.exec(cookie)![1];
      expect(prisma.db.sessions.map((s) => s.id)).toEqual([sha256(token)]);
      expect(prisma.db.users[0].lastLoginAt).toBeInstanceOf(Date);
      expect(prisma.db.journal).toMatchObject([
        { action: 'LOGIN_OK', authorId: 1 },
      ]);
    });

    it('answers the same 401 for a wrong password, an unknown address and a disabled account', async () => {
      prisma.db.users.push(
        user(),
        user({ id: 2, email: 'off@example.fr', active: false }),
      );
      const bodies = [];
      for (const body of [
        { email: 'ada@example.fr', password: 'wrong password!' },
        { email: 'nobody@example.fr', password: PASSWORD },
        { email: 'off@example.fr', password: PASSWORD },
      ]) {
        const res = await post('/auth/login').send(body).expect(401);
        expect(res.headers['set-cookie']).toBeUndefined();
        bodies.push(res.body);
      }
      expect(new Set(bodies.map((b) => JSON.stringify(b))).size).toBe(1);
      expect(bodies[0]).toMatchObject({
        statusCode: 401,
        message: 'Invalid credentials',
      });
      // Only accounts that exist are written, by their id.
      expect(prisma.db.journal).toMatchObject([
        { action: 'LOGIN_FAILED', targetType: 'User', targetId: 1 },
        { action: 'LOGIN_FAILED', targetType: 'User', targetId: 2 },
      ]);
      expect(prisma.db.sessions).toEqual([]);
    });

    it('refuses when the password, the address or the account changes during the check (#444)', async () => {
      for (const change of [
        { passwordHash: 'scrypt$other' },
        { email: 'new@example.fr' },
        { active: false },
      ]) {
        prisma.db.users = [user()];
        prisma.db.journal = [];
        const read = prisma.user.findUnique;
        // The account is read, then someone changes it: the write finds another account.
        prisma.user.findUnique = async (a) => {
          const found = { ...(await read(a))! };
          Object.assign(prisma.db.users[0], change);
          return found;
        };
        const res = await post('/auth/login')
          .send({ email: 'ada@example.fr', password: PASSWORD })
          .expect(401);
        prisma.user.findUnique = read;
        expect(res.headers['set-cookie']).toBeUndefined();
        expect(prisma.db.sessions).toEqual([]);
        expect(prisma.db.journal).toMatchObject([{ action: 'LOGIN_FAILED' }]);
      }
    });

    it('writes at most 100 refused logins a day for one account', async () => {
      prisma.db.users.push(user());
      for (let i = 0; i < 100; i++) {
        prisma.db.journal.push({
          action: 'LOGIN_FAILED',
          targetId: 1,
          createdAt: hoursAgo(1),
        });
      }
      await post('/auth/login')
        .send({ email: 'ada@example.fr', password: 'wrong password!' })
        .expect(401);
      expect(prisma.db.journal).toHaveLength(100);
    });

    it('says the temporary password expired only when the password is right', async () => {
      prisma.db.users.push(
        user({
          mustChangePassword: true,
          temporaryPasswordExpiresAt: hoursAgo(1),
        }),
      );
      const right = await post('/auth/login')
        .send({ email: 'ada@example.fr', password: PASSWORD })
        .expect(401);
      expect(right.body).toMatchObject({
        message: 'Temporary password expired',
        code: 'TEMP_PASSWORD_EXPIRED',
      });
      const wrong = await post('/auth/login')
        .send({ email: 'ada@example.fr', password: 'wrong password!' })
        .expect(401);
      expect((wrong.body as Json).message).toBe('Invalid credentials');
      expect(prisma.db.sessions).toEqual([]);
    });

    it('logs in with a valid temporary password and says the change is required', async () => {
      prisma.db.users.push(
        user({
          mustChangePassword: true,
          temporaryPasswordExpiresAt: hoursAhead(24),
        }),
      );
      const res = await post('/auth/login')
        .send({ email: 'ada@example.fr', password: PASSWORD })
        .expect(200);
      expect((res.body as Json).mustChangePassword).toBe(true);
    });

    it('removes the expired sessions of everybody', async () => {
      prisma.db.users.push(user());
      session({ expiresAt: hoursAgo(1) });
      await post('/auth/login')
        .send({ email: 'ada@example.fr', password: PASSWORD })
        .expect(200);
      expect(prisma.db.sessions).toHaveLength(1);
    });

    it('rejects a bad body field by field and an unknown field', async () => {
      const res = await post('/auth/login')
        .send({ email: 'nope', password: '' })
        .expect(400);
      expect((res.body as Json).message).toEqual(
        expect.arrayContaining([
          'email must be an email',
          'password should not be empty',
        ]),
      );
      await post('/auth/login')
        .send({ email: 'a@b.fr', password: 'x', admin: true })
        .expect(400);
    });
  });

  describe('busy server', () => {
    it('answers 503 with Retry-After when two hashes already run, on login and on password', async () => {
      prisma.db.users.push(user());
      const cookie = session();
      const busy = [hashPassword('a'), hashPassword('b')];
      const login = await post('/auth/login')
        .send({ email: 'ada@example.fr', password: PASSWORD })
        .expect(503);
      const password = await post('/auth/password', cookie)
        .send({
          currentPassword: PASSWORD,
          newPassword: 'a brand new password',
        })
        .expect(503);
      for (const res of [login, password]) {
        expect(res.body).toMatchObject({
          message: 'Server busy',
          code: 'SERVER_BUSY',
        });
        expect(res.headers['retry-after']).toBe('2');
      }
      expect(prisma.db.users[0].passwordHash).toBe(hash);
      await Promise.all(busy);
    });
  });

  describe('headers and previous session', () => {
    it('sends no-store on refused requests too', async () => {
      expect(
        (await http().get('/auth/me').expect(401)).headers['cache-control'],
      ).toBe('no-store');
      expect(
        (await http().post('/auth/login').expect(403)).headers['cache-control'],
      ).toBe('no-store');
    });

    it('ends the session of the cookie sent with the login', async () => {
      prisma.db.users.push(user());
      const old = session();
      await post('/auth/login', old)
        .send({ email: 'ada@example.fr', password: PASSWORD })
        .expect(200);
      expect(prisma.db.sessions).toHaveLength(1);
      await http().get('/auth/me').set('Cookie', old).expect(401);
    });
  });

  describe('origin check', () => {
    it('refuses a write without Origin or from another site, before anything else', async () => {
      for (const set of [undefined, 'https://evil.example', 'null']) {
        const r = http()
          .post('/auth/login')
          .send({ email: 'x', password: 'y' });
        const res = await (set ? r.set('Origin', set) : r).expect(403);
        expect(res.body).toMatchObject({
          message: 'Invalid origin',
          code: 'INVALID_ORIGIN',
        });
      }
      await http().post('/auth/logout').expect(403);
    });

    it('does not ask for Origin on a read', async () => {
      await http().get('/demo/open').expect(200);
    });
  });

  describe('write rights guard', () => {
    it('refuses a write route that says nothing: 401 without session, 403 with one', async () => {
      await post('/demo/write').expect(401);
      prisma.db.users.push(user());
      const res = await post('/demo/write', session()).expect(403);
      expect(res.body).toMatchObject({ code: 'FORBIDDEN' });
    });
  });

  describe('session guard', () => {
    it('closes every route that is not public', async () => {
      await http().get('/demo/closed').expect(401);
      await http().get('/auth/me').expect(401);
      await http()
        .get('/demo/closed')
        .set('Cookie', 'solalim_sid=forged')
        .expect(401);
    });

    it('lets a session through and reads it on a public route', async () => {
      prisma.db.users.push(user());
      const cookie = session();
      await http().get('/demo/closed').set('Cookie', cookie).expect(200);
      expect(
        (await http().get('/demo/open').set('Cookie', cookie)).body,
      ).toEqual({ user: 'ada@example.fr' });
      expect(
        (
          await http()
            .get('/demo/open')
            .set('Cookie', 'solalim_sid=forged')
            .expect(200)
        ).body,
      ).toEqual({
        user: null,
      });
    });

    it('refuses an idle, an old, a disabled and a temporary-password-expired session', async () => {
      prisma.db.users.push(
        user(),
        user({ id: 2, email: 'off@example.fr', active: false }),
        user({
          id: 3,
          email: 'tmp@example.fr',
          mustChangePassword: true,
          temporaryPasswordExpiresAt: hoursAgo(1),
        }),
      );
      const cookies = [
        session({ expiresAt: hoursAgo(1) }),
        session({ createdAt: new Date(Date.now() - 8 * 86_400_000) }),
        session({ userId: 2 }),
        session({ userId: 3 }),
      ];
      for (const cookie of cookies)
        await http().get('/auth/me').set('Cookie', cookie).expect(401);
    });

    it('slides the idle time at most once a minute and never past 7 days', async () => {
      prisma.db.users.push(user());
      const fresh = session({ lastSeenAt: new Date(Date.now() - 10_000) });
      const before = { ...prisma.db.sessions[0] };
      await http().get('/auth/me').set('Cookie', fresh).expect(200);
      expect(prisma.db.sessions[0]).toEqual(before);

      const stale = session({
        lastSeenAt: hoursAgo(1),
        expiresAt: hoursAhead(2),
      });
      await http().get('/auth/me').set('Cookie', stale).expect(200);
      expect(prisma.db.sessions[1].expiresAt.getTime()).toBeGreaterThan(
        Date.now() + 7.9 * 3_600_000,
      );

      const old = session({
        createdAt: new Date(Date.now() - 6.9 * 86_400_000),
        lastSeenAt: hoursAgo(1),
        expiresAt: hoursAhead(2),
      });
      await http().get('/auth/me').set('Cookie', old).expect(200);
      expect(prisma.db.sessions[2].expiresAt.getTime()).toBeLessThan(
        Date.now() + 3 * 3_600_000,
      );
    });

    it('with a temporary password only /auth/me, /auth/password and logout work', async () => {
      prisma.db.users.push(
        user({
          mustChangePassword: true,
          temporaryPasswordExpiresAt: hoursAhead(24),
        }),
      );
      const cookie = session();
      const res = await http()
        .get('/demo/closed')
        .set('Cookie', cookie)
        .expect(403);
      expect(res.body).toMatchObject({
        message: 'Password change required',
        code: 'PASSWORD_CHANGE_REQUIRED',
      });
      const me = await http().get('/auth/me').set('Cookie', cookie).expect(200);
      expect((me.body as Json).mustChangePassword).toBe(true);
      expect(
        (await http().get('/demo/open').set('Cookie', cookie)).body,
      ).toEqual({ user: null });
      await post('/auth/logout', cookie).expect(204);
    });
  });

  describe('POST /auth/password', () => {
    const change = (cookie: string, body: object) =>
      post('/auth/password', cookie).send(body);

    it('changes the password, ends the temporary state and closes the other sessions only', async () => {
      prisma.db.users.push(
        user({
          mustChangePassword: true,
          temporaryPasswordExpiresAt: hoursAhead(24),
        }),
      );
      const mine = session();
      session();
      session({ userId: 2 });

      await change(mine, {
        currentPassword: PASSWORD,
        newPassword: 'a brand new password',
      }).expect(204);

      expect(prisma.db.users[0]).toMatchObject({
        mustChangePassword: false,
        temporaryPasswordExpiresAt: null,
      });
      expect(prisma.db.users[0].passwordHash).toMatch(/^scrypt\$65536\$8\$2\$/);
      expect(prisma.db.sessions.map((s) => s.userId).sort()).toEqual([1, 2]);
      await http().get('/auth/me').set('Cookie', mine).expect(200);
      expect(prisma.db.journal).toMatchObject([
        { action: 'PASSWORD_CHANGED', authorId: 1 },
      ]);
      // The new password works.
      await post('/auth/login')
        .send({ email: 'ada@example.fr', password: 'a brand new password' })
        .expect(200);
    });

    it('keeps the temporary password an admin set while the current one was checked (#453)', async () => {
      prisma.db.users.push(user());
      const mine = session();
      session();
      const read = prisma.user.findUniqueOrThrow;
      // The account is read, then an admin resets it: the write finds another password.
      prisma.user.findUniqueOrThrow = async (a) => {
        const found = { ...(await read(a)) };
        Object.assign(prisma.db.users[0], {
          passwordHash: 'scrypt$reset',
          mustChangePassword: true,
        });
        return found;
      };
      let res;
      try {
        res = await change(mine, {
          currentPassword: PASSWORD,
          newPassword: 'a brand new password',
        }).expect(409);
      } finally {
        prisma.user.findUniqueOrThrow = read;
      }
      expect(res.body).toMatchObject({ code: 'CONCURRENT_CHANGE' });
      expect(prisma.db.users[0]).toMatchObject({
        passwordHash: 'scrypt$reset',
        mustChangePassword: true,
      });
      // The other sessions stay: nothing was written.
      expect(prisma.db.sessions).toHaveLength(2);
      expect(prisma.db.journal).toEqual([]);
    });

    it('refuses with the exact texts of the contract', async () => {
      prisma.db.users.push(user());
      const cookie = session();
      const message = async (body: object) =>
        ((await change(cookie, body).expect(400)).body as Json).message;
      expect(
        await message({
          currentPassword: 'not the one!!',
          newPassword: 'a brand new password',
        }),
      ).toEqual(['currentPassword is incorrect']);
      expect(
        await message({
          currentPassword: PASSWORD,
          newPassword: ' ADA@example.fr',
        }),
      ).toEqual(['newPassword must be different from the email']);
      expect(
        await message({ currentPassword: PASSWORD, newPassword: PASSWORD }),
      ).toEqual(['newPassword must be different from the current password']);
      expect(
        await message({ currentPassword: PASSWORD, newPassword: 'short' }),
      ).toEqual(['newPassword must be longer than or equal to 12 characters']);
      expect(prisma.db.users[0].passwordHash).toBe(hash);
    });

    it('needs a session and the right origin', async () => {
      await post('/auth/password')
        .send({ currentPassword: 'x', newPassword: 'y'.repeat(12) })
        .expect(401);
      await http().post('/auth/password').send({}).expect(403);
    });
  });

  describe('password forgotten (V6)', () => {
    const forgot = (email: string) =>
      post('/auth/password/forgot').send({ email });
    const reset = (body: object) => post('/auth/password/reset').send(body);
    /** The token of the link in the last e-mail. */
    const sentToken = () => {
      const { text } = mail.send.mock.calls.at(-1)![0];
      return /token=([\w-]{43})/.exec(text)![1];
    };

    it('sends a link by e-mail and keeps only the hash of its token', async () => {
      prisma.db.users.push(user());
      await forgot(' ADA@Example.fr ').expect(204);
      expect(mail.send).toHaveBeenCalledWith(
        expect.objectContaining({ to: 'ada@example.fr' }),
      );
      const token = sentToken();
      expect(prisma.db.resets).toMatchObject([
        { id: sha256(token), userId: 1 },
      ]);
      const life = prisma.db.resets[0].expiresAt.getTime() - Date.now();
      expect(life).toBeGreaterThan(59 * 60_000);
      expect(life).toBeLessThanOrEqual(60 * 60_000);
    });

    it('answers 204 for an unknown or disabled address and sends nothing', async () => {
      prisma.db.users.push(user({ active: false }));
      await forgot('ada@example.fr').expect(204);
      await forgot('nobody@example.fr').expect(204);
      expect(mail.send).not.toHaveBeenCalled();
      expect(prisma.db.resets).toEqual([]);
    });

    it('sends one link every five minutes at most, then a new one replaces the old', async () => {
      prisma.db.users.push(user());
      await forgot('ada@example.fr').expect(204);
      await forgot('ada@example.fr').expect(204);
      expect(mail.send).toHaveBeenCalledTimes(1);
      prisma.db.resets[0].createdAt = new Date(Date.now() - 6 * 60_000);
      await forgot('ada@example.fr').expect(204);
      expect(mail.send).toHaveBeenCalledTimes(2);
      expect(prisma.db.resets).toHaveLength(1);
      expect(prisma.db.resets[0].id).toBe(sha256(sentToken()));
    });

    it.each([{ email: 'new@example.fr' }, { active: false }])(
      'sends nothing when the account changes during the request: %j (#460)',
      async (change) => {
        prisma.db.users.push(user());
        // What another request commits while this one waits for the lock.
        prisma.$queryRaw = () => {
          Object.assign(prisma.db.users[0], change);
          return Promise.resolve([]);
        };
        await forgot('ada@example.fr').expect(204);
        expect(mail.send).not.toHaveBeenCalled();
        expect(prisma.db.resets).toEqual([]);
      },
    );

    it('limits tries like the login and refuses a bad address', async () => {
      await forgot('not an address').expect(400);
      for (let i = 0; i < 5; i++) await forgot('nobody@example.fr').expect(204);
      await forgot('nobody@example.fr').expect(429);
    });

    it('sets the new password, ends every session, uses the link up and clears the temporary state', async () => {
      prisma.db.users.push(
        user({
          mustChangePassword: true,
          temporaryPasswordExpiresAt: hoursAhead(24),
        }),
      );
      session();
      session({ impersonatorId: 9, userId: 2 });
      prisma.db.sessions.push({
        ...prisma.db.sessions[1],
        userId: 3,
        impersonatorId: 1,
      });
      await forgot('ada@example.fr').expect(204);
      const token = sentToken();

      await reset({ token, newPassword: 'a brand new password' }).expect(204);

      expect(prisma.db.users[0]).toMatchObject({
        mustChangePassword: false,
        temporaryPasswordExpiresAt: null,
      });
      expect(prisma.db.users[0].passwordHash).toMatch(/^scrypt\$65536\$8\$2\$/);
      expect(prisma.db.resets).toEqual([]);
      // Own sessions and the support sessions opened by this account: gone. Others stay.
      expect(prisma.db.sessions.map((s) => s.userId)).toEqual([2]);
      expect(prisma.db.journal).toMatchObject([
        { action: 'PASSWORD_RESET_BY_LINK', authorId: 1 },
      ]);
      await post('/auth/login')
        .send({ email: 'ada@example.fr', password: 'a brand new password' })
        .expect(200);
      // A second use of the link fails.
      await reset({ token, newPassword: 'another new password' }).expect(400);
    });

    it('refuses an unknown, an expired and a used link, and a disabled account, with one code', async () => {
      prisma.db.users.push(user());
      const body = {
        token: 'x'.repeat(43),
        newPassword: 'a brand new password',
      };
      const res = await reset(body).expect(400);
      expect(res.body).toMatchObject({ code: 'RESET_LINK_INVALID' });
      prisma.db.resets.push({
        id: sha256(body.token),
        userId: 1,
        createdAt: hoursAgo(2),
        expiresAt: hoursAgo(1),
      });
      await reset(body).expect(400);
      prisma.db.resets[0].expiresAt = hoursAhead(1);
      prisma.db.users[0].active = false;
      await reset(body).expect(400);
      expect(prisma.db.users[0].passwordHash).toBe(hash);
    });

    it('refuses a link sent before the account changed (password, address, stop, login), and a link used twice at once', async () => {
      prisma.db.users.push(user());
      await forgot('ada@example.fr').expect(204);
      const token = sentToken();
      const body = { token, newPassword: 'a brand new password' };
      prisma.db.users[0].updatedAt = new Date(Date.now() + 1000);
      await reset(body).expect(400);
      prisma.db.users[0].updatedAt = undefined;
      const [a, b] = await Promise.all([reset(body), reset(body)]);
      expect([a.status, b.status].sort()).toEqual([204, 400]);
      expect(prisma.db.resets).toEqual([]);
    });

    it('refuses when the account is stopped or changed while the password is hashed', async () => {
      for (const change of [
        (u: UserRow) => (u.active = false),
        (u: UserRow) => (u.updatedAt = new Date(Date.now() + 1000)),
      ]) {
        prisma.db.users.length = 0;
        prisma.db.users.push(user());
        prisma.db.resets.length = 0;
        mail.send.mockClear();
        await forgot('ada@example.fr').expect(204);
        const token = sentToken();
        // The link is read, then an admin acts: the write finds another account.
        const read = prisma.passwordResetToken.findUnique;
        prisma.passwordResetToken.findUnique = async (a) => {
          const found = await read(a);
          const snapshot = { ...found, user: { ...found!.user! } };
          change(prisma.db.users[0]);
          return snapshot;
        };
        await reset({ token, newPassword: 'a brand new password' }).expect(400);
        prisma.passwordResetToken.findUnique = read;
        expect(prisma.db.users[0].passwordHash).toBe(hash);
      }
    });

    it('does not put a first name typed by a stranger in the e-mail', async () => {
      prisma.db.users.push(user({ firstName: 'Voir https://evil.example' }));
      await forgot('ada@example.fr').expect(204);
      const { text } = mail.send.mock.calls[0][0];
      expect(text).toMatch(/^Bonjour,\n/);
      expect(text).not.toContain('evil');
    });

    it('refuses a bad body and a password equal to the address', async () => {
      prisma.db.users.push(user());
      await forgot('ada@example.fr').expect(204);
      const token = sentToken();
      await reset({
        token: 'short',
        newPassword: 'a brand new password',
      }).expect(400);
      await reset({ token, newPassword: 'short' }).expect(400);
      await reset({ token, newPassword: 'ada@example.fr' }).expect(400);
      expect(prisma.db.users[0].passwordHash).toBe(hash);
      expect(prisma.db.resets).toHaveLength(1);
    });

    it('answers 404 while the parity flag is off', async () => {
      await app.close();
      await start(false);
      await forgot('ada@example.fr').expect(404);
      await reset({
        token: 'x'.repeat(43),
        newPassword: 'a brand new password',
      }).expect(404);
    });
  });

  describe('attempt limits (ADR 0005, section 4)', () => {
    const login = (email: string, ip = '203.0.113.1') =>
      post('/auth/login')
        .set('X-Forwarded-For', ip)
        .send({ email, password: 'wrong password' });

    it('allows 5 logins per IP and address, then 429 with Retry-After', async () => {
      prisma.db.users.push(user());
      for (let i = 0; i < 5; i++) await login('ada@example.fr').expect(401);
      // Same address after normalization: same counter.
      const res = await login(' ADA@example.fr').expect(429);
      expect(res.headers['retry-after']).toMatch(/^\d+$/);
      expect(res.body).toEqual({
        statusCode: 429,
        error: 'Too Many Requests',
        message: 'Too Many Requests',
      });
      // Not per address alone: the real user, from another IP, can still log in.
      await login('ada@example.fr', '198.51.100.7').expect(401);
    });

    it('counts an IPv6 /64 as one IP', async () => {
      for (let i = 1; i <= 5; i++)
        await login('ada@example.fr', `2001:db8:1:2::${i}`).expect(401);
      await login('ada@example.fr', '2001:db8:1:2::99').expect(429);
    });

    it('allows 30 logins per IP, whatever the address', async () => {
      // Bad bodies are counted too (the limit runs before the validation), and cost no hash.
      for (let i = 0; i < 30; i++) await login(`not-an-email-${i}`).expect(400);
      await login('other@example.fr').expect(429);
      await login('other@example.fr', '198.51.100.7').expect(401);
    });

    it('allows 5 password changes per account', async () => {
      prisma.db.users.push(user());
      const cookie = session();
      const body = {
        currentPassword: 'not the one!!',
        newPassword: 'x'.repeat(12),
      };
      for (let i = 0; i < 5; i++)
        await post('/auth/password', cookie).send(body).expect(400);
      await post('/auth/password', cookie).send(body).expect(429);
    });
  });

  describe('POST /auth/register (V4)', () => {
    const body = {
      email: ' NEW@Example.fr ',
      firstName: ' jEAN-pierre ',
      lastName: 'dupont',
      phone: '06 12 34 56 78',
      password: PASSWORD,
    };

    it('creates a plain account, puts the names in shape and opens a session', async () => {
      const res = await post('/auth/register').send(body).expect(201);

      expect(res.body).toMatchObject({
        id: 1,
        email: 'new@example.fr',
        firstName: 'Jean-Pierre',
        lastName: 'Dupont',
        globalRole: 'NONE',
        mustChangePassword: false,
        regions: [],
        memberships: [],
      });
      expect(JSON.stringify(res.body)).not.toMatch(/scrypt\$|passwordHash/);
      const token = /solalim_sid=([^;]+)/.exec(
        String(res.headers['set-cookie']),
      )![1];
      expect(prisma.db.sessions.map((s) => s.id)).toEqual([sha256(token)]);
      expect(prisma.db.users[0]).toMatchObject({ phone: '06 12 34 56 78' });
      expect(prisma.db.users[0].passwordHash).toMatch(/^scrypt\$/);
      expect(prisma.db.journal).toMatchObject([
        {
          action: 'USER_REGISTERED',
          authorId: 1,
          targetType: 'User',
          targetId: 1,
        },
      ]);
      // The new session works.
      await http()
        .get('/demo/closed')
        .set('Cookie', `solalim_sid=${token}`)
        .expect(200);
    });

    it('answers 409 EMAIL_TAKEN for an address in use, active or disabled', async () => {
      prisma.db.users.push(
        user({ email: 'new@example.fr' }),
        user({ id: 2, email: 'off@example.fr', active: false }),
      );
      for (const email of ['NEW@example.fr', 'off@example.fr']) {
        const res = await post('/auth/register')
          .send({ ...body, email })
          .expect(409);
        expect(res.body).toMatchObject({ code: 'EMAIL_TAKEN' });
        expect(res.headers['set-cookie']).toBeUndefined();
      }
      expect(prisma.db.users).toHaveLength(2);
      expect(prisma.db.sessions).toEqual([]);
    });

    it('refuses a bad body, with no role or flag taken from it', async () => {
      for (const [i, bad] of [
        { ...body, password: 'short' },
        { ...body, password: 'x'.repeat(129) },
        { ...body, email: 'not-an-email' },
        { ...body, firstName: '   ' },
        { ...body, phone: 'abc' },
        { ...body, globalRole: 'NATIONAL_ADMIN' },
        { ...body, active: false },
      ].entries())
        // One IP each: the tries are limited per IP and address.
        await post('/auth/register')
          .set('X-Forwarded-For', `198.51.100.${i}`)
          .send(bad)
          .expect(400);
      // The password may not be the address.
      await post('/auth/register')
        .set('X-Forwarded-For', '198.51.100.99')
        .send({
          ...body,
          email: 'longaddress@x.fr',
          password: 'longaddress@x.fr',
        })
        .expect(400);
      expect(prisma.db.users).toEqual([]);
    });

    it('answers 404 for every try while the parity flag is off, and counts none', async () => {
      await app.close();
      await start(false);
      for (let i = 0; i < 6; i++)
        await post('/auth/register')
          .set('X-Forwarded-For', '203.0.113.50')
          .send(body)
          .expect(404);
      expect(prisma.db.users).toEqual([]);
    });

    it('refuses an address with spaces: the database would, with a 500', async () => {
      await post('/auth/register')
        .send({ ...body, email: '"a b"@example.fr' })
        .expect(400);
      expect(prisma.db.users).toEqual([]);
    });

    it('ends the session of the cookie sent with it', async () => {
      prisma.db.users.push(user({ email: 'ada@example.fr' }));
      const old = session();
      await post('/auth/register', old).send(body).expect(201);
      expect(prisma.db.sessions).toHaveLength(1);
      expect(prisma.db.sessions[0].userId).toBe(2);
    });

    it('needs the right origin and limits tries like the login', async () => {
      await http().post('/auth/register').send(body).expect(403);
      for (let i = 0; i < 5; i++)
        await post('/auth/register')
          .set('X-Forwarded-For', '203.0.113.9')
          .send({ ...body, password: 'x' })
          .expect(400);
      await post('/auth/register')
        .set('X-Forwarded-For', '203.0.113.9')
        .send(body)
        .expect(429);
    });
  });

  describe('support session (ADR 0005, section 9)', () => {
    const admin = () => user({ id: 1, globalRole: 'NATIONAL_ADMIN' });
    const target = (over: Partial<UserRow> = {}) =>
      user({ id: 2, email: 'bob@example.fr', firstName: 'Bob', ...over });
    /** A support session of user 2, opened by user 1. */
    const support = (over: Partial<SessionRow> = {}) =>
      session({ userId: 2, impersonatorId: 1, ...over });

    it('opens a read-only session as the account and ends the admin session', async () => {
      prisma.db.users.push(admin(), target());
      const res = await post('/auth/impersonate/2', session()).expect(200);

      expect(res.body).toMatchObject({
        id: 2,
        email: 'bob@example.fr',
        impersonatedBy: { id: 1, firstName: 'Ada', lastName: 'Lovelace' },
      });
      expect(JSON.stringify(res.body)).not.toMatch(/scrypt\$|passwordHash/);
      const cookie = String(res.headers['set-cookie']);
      const token = /solalim_sid=([^;]+)/.exec(cookie)![1];
      expect(prisma.db.sessions).toMatchObject([
        { id: sha256(token), userId: 2, impersonatorId: 1 },
      ]);
      const left = prisma.db.sessions[0].expiresAt.getTime() - Date.now();
      expect(left).toBeGreaterThan(59 * 60_000);
      expect(left).toBeLessThanOrEqual(60 * 60_000);
      expect(prisma.db.journal).toMatchObject([
        {
          action: 'IMPERSONATION_STARTED',
          authorId: 1,
          targetType: 'User',
          targetId: 2,
        },
      ]);
    });

    it.each([
      ['a plain account', { globalRole: 'NONE' }],
      ['a regional admin', { globalRole: 'REGIONAL_ADMIN' }],
    ])('refuses %s', async (_name, role) => {
      prisma.db.users.push(user(role), target());
      await post('/auth/impersonate/2', session()).expect(403);
      expect(prisma.db.journal).toEqual([]);
    });

    it('refuses a visitor', async () => {
      await post('/auth/impersonate/2').expect(401);
    });

    it.each([
      ['another national admin', { globalRole: 'NATIONAL_ADMIN' }, 403],
      ['a disabled account', { active: false }, 409],
      [
        'an account with a temporary password',
        { mustChangePassword: true },
        409,
      ],
    ])('refuses to act as %s', async (_name, over, status) => {
      prisma.db.users.push(admin(), target(over));
      await post('/auth/impersonate/2', session()).expect(status);
      expect(prisma.db.journal).toEqual([]);
      expect(prisma.db.sessions).toHaveLength(1);
    });

    it('refuses oneself, an unknown account and a bad id', async () => {
      prisma.db.users.push(admin());
      const cookie = session();
      const self = await post('/auth/impersonate/1', cookie).expect(409);
      expect((self.body as Json).code).toBe('SELF_ACTION');
      await post('/auth/impersonate/9', cookie).expect(404);
      await post('/auth/impersonate/abc', cookie).expect(400);
    });

    it('only reads: writes answer 403, reads work', async () => {
      prisma.db.users.push(admin(), target());
      const cookie = support();
      await http().get('/demo/closed').set('Cookie', cookie).expect(200);
      const write = await post('/demo/write', cookie).expect(403);
      expect((write.body as Json).code).toBe('IMPERSONATION_READ_ONLY');
      await post('/auth/password', cookie).send({}).expect(403);
      // No second support session from a support session.
      await post('/auth/impersonate/3', cookie).expect(403);
    });

    it('shows the admin behind the session on GET /auth/me', async () => {
      prisma.db.users.push(admin(), target());
      const res = await http()
        .get('/auth/me')
        .set('Cookie', support())
        .expect(200);
      expect(res.body).toMatchObject({
        id: 2,
        impersonatedBy: { id: 1, firstName: 'Ada', lastName: 'Lovelace' },
      });
    });

    // What another request commits while this one waits for the lock.
    const duringTheLock = (change: () => void) => {
      prisma.$queryRaw = () => {
        change();
        return Promise.resolve([]);
      };
    };

    it.each([
      ['/auth/impersonate/2', 401],
      ['/auth/impersonate/stop', 409],
    ])(
      'opens nothing when the session ends during %s (#444)',
      async (url, status) => {
        prisma.db.users.push(admin(), target());
        const mine = url.endsWith('stop') ? support() : session();
        duringTheLock(() => (prisma.db.sessions = []));
        await post(url, mine).expect(status);
        expect(prisma.db.sessions).toEqual([]);
        expect(prisma.db.journal).toEqual([]);
      },
    );

    it.each([
      [{ active: false }, 409],
      [{ mustChangePassword: true }, 409],
      [{ globalRole: 'NATIONAL_ADMIN' }, 403],
    ])(
      'checks the account as it is after the lock: %j (#444)',
      async (change, status) => {
        prisma.db.users.push(admin(), target());
        const mine = session();
        duringTheLock(() => Object.assign(prisma.db.users[1], change));
        await post('/auth/impersonate/2', mine).expect(status);
        // The admin keeps their own session.
        expect(prisma.db.sessions).toMatchObject([{ userId: 1 }]);
      },
    );

    it('gives the admin a normal session back, without a password', async () => {
      prisma.db.users.push(admin(), target());
      const res = await post('/auth/impersonate/stop', support()).expect(200);

      expect(res.body).toMatchObject({ id: 1, impersonatedBy: null });
      const cookie = String(res.headers['set-cookie']);
      const token = /solalim_sid=([^;]+)/.exec(cookie)![1];
      expect(prisma.db.sessions).toMatchObject([
        { id: sha256(token), userId: 1 },
      ]);
      expect(prisma.db.sessions[0].impersonatorId).toBeUndefined();
      expect(prisma.db.journal).toMatchObject([
        {
          action: 'IMPERSONATION_ENDED',
          authorId: 1,
          targetType: 'User',
          targetId: 2,
        },
      ]);
    });

    it('writes the end of the support under the admin name on logout', async () => {
      prisma.db.users.push(admin(), target());
      await post('/auth/logout', support()).expect(204);
      expect(prisma.db.sessions).toEqual([]);
      expect(prisma.db.journal).toMatchObject([
        { action: 'IMPERSONATION_ENDED', authorId: 1, targetId: 2 },
      ]);
    });

    it('lets the admin leave even if the account got a temporary password', async () => {
      prisma.db.users.push(
        admin(),
        target({
          mustChangePassword: true,
          temporaryPasswordExpiresAt: hoursAhead(24),
        }),
      );
      await post('/auth/impersonate/stop', support()).expect(200);
    });

    it('ends the support sessions of an admin who changes their password', async () => {
      prisma.db.users.push(admin(), target());
      const mine = session();
      const helping = support();
      await post('/auth/password', mine)
        .send({
          currentPassword: PASSWORD,
          newPassword: 'a brand new password',
        })
        .expect(204);
      // The stolen cookie of the admin could otherwise get an admin session back with `stop`.
      await post('/auth/impersonate/stop', helping).expect(401);
      expect(prisma.db.sessions).toHaveLength(1);
    });

    it('has nothing to stop in a normal session', async () => {
      prisma.db.users.push(admin());
      const res = await post('/auth/impersonate/stop', session()).expect(409);
      expect((res.body as Json).code).toBe('NOT_IMPERSONATING');
    });

    it('ends after one hour, even if the session slid further', async () => {
      prisma.db.users.push(admin(), target());
      const cookie = support({
        createdAt: hoursAgo(2),
        lastSeenAt: new Date(),
        expiresAt: hoursAhead(8),
      });
      await http().get('/auth/me').set('Cookie', cookie).expect(401);
    });

    it.each([
      ['is disabled', { active: false }],
      ['is no longer a national admin', { globalRole: 'NONE' }],
    ])('ends when the admin %s', async (_name, over) => {
      prisma.db.users.push(user({ id: 1, ...over }), target());
      await http().get('/auth/me').set('Cookie', support()).expect(401);
    });
  });

  describe('POST /auth/logout', () => {
    it('deletes the session, clears the cookie and writes the journal', async () => {
      prisma.db.users.push(user());
      const res = await post('/auth/logout', session()).expect(204);
      expect(String(res.headers['set-cookie'])).toMatch(
        /^solalim_sid=; HttpOnly; SameSite=Lax; Path=\/; Max-Age=0$/,
      );
      expect(prisma.db.sessions).toEqual([]);
      expect(prisma.db.journal).toMatchObject([
        { action: 'LOGOUT', authorId: 1 },
      ]);
    });

    it('works without a session', async () => {
      const res = await post('/auth/logout').expect(204);
      expect(String(res.headers['set-cookie'])).toContain('Max-Age=0');
    });
  });

  it('gives a regional admin their regions', async () => {
    prisma.db.users.push(user({ globalRole: 'REGIONAL_ADMIN' }));
    prisma.db.admins.push({
      region: {
        id: 5,
        code: '76',
        name: 'Occitanie',
        open: false,
        openedAt: null,
      },
    });
    const res = await http()
      .get('/auth/me')
      .set('Cookie', session())
      .expect(200);
    expect((res.body as Json).regions).toEqual([
      { id: 5, code: '76', name: 'Occitanie', open: false, openedAt: null },
    ]);
  });
});
