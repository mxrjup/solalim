import { INestApplication, MiddlewareConsumer } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { setupApp } from '../app.setup';
import { noStore } from '../auth/no-store.middleware';
import type { AuthRequest, AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { PrismaService } from '../prisma/prisma.service';
import { JournalApiModule } from './journal-api.module';
import { JournalController } from './journal.controller';
import { JOURNAL_LIMIT, JournalReadService } from './journal-read.service';

/** Real controller, service and parity guard; the account comes from a header. */
describe('Journal route (HTTP)', () => {
  let app: INestApplication<App>;
  let parity = true;
  const prisma = { journalEntry: { findMany: jest.fn() } };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [JournalController],
      providers: [
        JournalReadService,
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
    prisma.journalEntry.findMany.mockResolvedValue([
      {
        id: 3,
        createdAt: new Date('2026-12-19T08:00:00Z'),
        action: 'USER_UPDATED',
        authorId: 7,
        author: { id: 7, firstName: 'Camille', lastName: 'Durand' },
        targetType: 'User',
        targetId: 12,
        details: { changed: ['lastName'] },
      },
      {
        id: 2,
        createdAt: new Date('2026-12-18T08:00:00Z'),
        action: 'NETWORK_DELETED',
        authorId: null,
        author: null,
        targetType: 'Network',
        targetId: 5,
        details: null,
      },
    ]);
  });

  const get = (role: string) =>
    request(app.getHttpServer()).get('/journal').set('x-role', role);

  it('is hidden like an unknown route while the parity flag is off', async () => {
    parity = false;
    await get('NATIONAL_ADMIN').expect(404);
    expect(prisma.journalEntry.findMany).not.toHaveBeenCalled();
  });

  it('gives a national admin the latest actions, newest first, with their author', async () => {
    const res = await get('NATIONAL_ADMIN').expect(200);
    expect(res.body).toEqual([
      {
        id: 3,
        createdAt: '2026-12-19T08:00:00.000Z',
        action: 'USER_UPDATED',
        author: { id: 7, firstName: 'Camille', lastName: 'Durand' },
        targetType: 'User',
        targetId: 12,
        details: { changed: ['lastName'] },
      },
      {
        id: 2,
        createdAt: '2026-12-18T08:00:00.000Z',
        action: 'NETWORK_DELETED',
        author: null,
        targetType: 'Network',
        targetId: 5,
        details: null,
      },
    ]);
    expect(prisma.journalEntry.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: JOURNAL_LIMIT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
    );
  });

  it.each(['REGIONAL_ADMIN', 'NONE'])('refuses a %s account', async (role) => {
    const res = await get(role).expect(403);
    expect(res.body).toMatchObject({ code: 'FORBIDDEN' });
    expect(prisma.journalEntry.findMany).not.toHaveBeenCalled();
  });

  it('marks the answers as never cached', () => {
    const forRoutes = jest.fn();
    const apply = jest.fn(() => ({ forRoutes }));
    new JournalApiModule().configure({
      apply,
    } as unknown as MiddlewareConsumer);
    expect(apply).toHaveBeenCalledWith(noStore);
    expect(forRoutes).toHaveBeenCalledWith('journal');
  });
});
