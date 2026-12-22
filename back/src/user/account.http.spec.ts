import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { setupApp } from '../app.setup';
import type { AuthRequest, AuthUser } from '../auth/auth.types';
import { WriteRightsGuard } from '../auth/write-rights.guard';
import { PrismaService } from '../prisma/prisma.service';
import { AccountController } from './account.controller';
import { AccountService } from './account.service';

/** Real controller, service and write guard; the account comes from a header. */
describe('Account routes (HTTP, real guards)', () => {
  let app: INestApplication<App>;
  let parity = true;
  const row = {
    email: 'a@example.org',
    firstName: 'Ana',
    lastName: 'Bé',
    phone: null as string | null,
  };
  const prisma = {
    user: {
      findUniqueOrThrow: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    networkMembership: { updateMany: jest.fn() },
    session: { deleteMany: jest.fn() },
    journalEntry: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  const env: Record<string, unknown> = { COOKIE_SECURE: false };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AccountController],
      providers: [
        AccountService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              key === 'FEATURE_PARITE' ? parity : env[key],
          },
        },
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
    parity = true;
    prisma.$transaction.mockImplementation((work: (tx: unknown) => unknown) =>
      work(prisma),
    );
    prisma.user.findUniqueOrThrow.mockResolvedValue(row);
    prisma.user.update.mockImplementation(
      ({ data }: { data: Partial<typeof row> }) => ({
        ...row,
        ...Object.fromEntries(
          Object.entries(data).filter(([, v]) => v !== undefined),
        ),
      }),
    );
    prisma.user.updateMany.mockResolvedValue({ count: 1 });
  });

  const http = () => request(app.getHttpServer());
  const patch = (body: object) =>
    http().patch('/account').set('x-role', 'NONE').send(body);
  const journaled = () =>
    (prisma.journalEntry.create.mock.calls as [{ data: object }][]).map(
      ([a]) => a.data,
    );

  it('answers 404 while the parity flag is off', async () => {
    parity = false;
    await http().get('/account').set('x-role', 'NONE').expect(404);
    await http().post('/account/leave').set('x-role', 'NONE').expect(404);
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it('needs a session', async () => {
    await http().get('/account').expect(403);
  });

  it('reads only the caller, without the hash', async () => {
    const res = await http().get('/account').set('x-role', 'NONE').expect(200);
    expect(res.body).toEqual(row);
    expect(prisma.user.findUniqueOrThrow).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 7 } }),
    );
  });

  it('updates names and phone, journals the field names only', async () => {
    const res = await patch({
      firstName: ' Anna ',
      phone: ' 06 12 34 56 78 ',
    }).expect(200);
    expect(res.body).toEqual({
      ...row,
      firstName: 'Anna',
      phone: '06 12 34 56 78',
    });
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 7 },
        data: {
          firstName: 'Anna',
          lastName: undefined,
          phone: '06 12 34 56 78',
        },
      }),
    );
    expect(journaled()).toEqual([
      {
        action: 'USER_UPDATED',
        authorId: 7,
        targetType: 'User',
        targetId: 7,
        details: { changed: ['firstName', 'phone'] },
      },
    ]);
  });

  it('removes the phone with an empty string; no change, no journal line', async () => {
    prisma.user.findUniqueOrThrow.mockResolvedValue({ ...row, phone: '0612' });
    await patch({ phone: '' }).expect(200);
    expect(
      (prisma.user.update.mock.calls as [{ data: object }][])[0][0].data,
    ).toMatchObject({ phone: null });
    prisma.user.update.mockClear();
    await patch({ phone: null }).expect(200);
    expect(
      (prisma.user.update.mock.calls as [{ data: object }][])[0][0].data,
    ).toMatchObject({ phone: null });
    jest.clearAllMocks();
    prisma.user.findUniqueOrThrow.mockResolvedValue(row);
    await patch({ firstName: 'Ana' }).expect(200);
    await patch({}).expect(200);
    expect(prisma.journalEntry.create).not.toHaveBeenCalled();
  });

  it.each([
    [{ email: 'b@example.org' }],
    [{ firstName: '' }],
    [{ firstName: null }],
    [{ lastName: 'x'.repeat(101) }],
    [{ phone: 'call me' }],
    [{ phone: '(((...)))' }],
    [{ phone: '1'.repeat(21) }],
  ])('refuses %j with 400', async (body) => {
    await patch(body).expect(400);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('leaves: memberships end, account stops, sessions end, cookie cleared', async () => {
    const res = await http()
      .post('/account/leave')
      .set('x-role', 'NONE')
      .expect(204);
    expect(res.headers['set-cookie']?.[0]).toMatch(/^solalim_sid=;.*Max-Age=0/);
    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: 7, active: true, globalRole: 'NONE' },
      data: { active: false, deactivatedById: 7 },
    });
    expect(prisma.networkMembership.updateMany).toHaveBeenCalledWith({
      where: {
        userId: 7,
        OR: [
          { validUntil: null },
          { validUntil: { gt: expect.any(Date) as Date } },
        ],
      },
      data: { validUntil: expect.any(Date) as Date },
    });
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      // The support sessions opened by this account end with it (ADR 0005, section 9).
      where: { OR: [{ userId: 7 }, { impersonatorId: 7 }] },
    });
    expect(journaled()).toEqual([
      expect.objectContaining({ action: 'USER_DEACTIVATED', targetId: 7 }),
    ]);
  });

  it.each(['REGIONAL_ADMIN', 'NATIONAL_ADMIN'])(
    'refuses to let a %s leave',
    async (role) => {
      const res = await http()
        .post('/account/leave')
        .set('x-role', role)
        .expect(403);
      expect(res.body).toMatchObject({ code: 'ADMIN_ACCOUNT' });
      expect(res.headers['set-cookie']).toBeUndefined();
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    },
  );

  it('refuses when the account was promoted meanwhile, and changes nothing', async () => {
    prisma.user.updateMany.mockResolvedValue({ count: 0 });
    await http().post('/account/leave').set('x-role', 'NONE').expect(403);
    expect(prisma.networkMembership.updateMany).not.toHaveBeenCalled();
    expect(prisma.session.deleteMany).not.toHaveBeenCalled();
  });
});
