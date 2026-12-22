import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { Prisma } from '../../generated/prisma/client';
import { png } from 'test/images';
import { setupApp } from '../app.setup';
import type { AuthRequest, AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { WriteRightsGuard } from '../auth/write-rights.guard';
import { MinioService } from '../minio/minio.service';
import { PrismaService } from '../prisma/prisma.service';
import { NetworkController } from './network.controller';
import { NetworkService } from './network.service';

/** Real controller, service, PermissionService and write guard; the account comes from a header. */
describe('Network write rights (HTTP, real guards)', () => {
  let app: INestApplication<App>;
  const row = {
    id: 3,
    name: 'Réseau',
    description: null,
    location: null,
    communeId: 11,
    imageKey: 'old.png',
    visible: true,
    active: true,
  };
  const prisma = {
    network: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    commune: { count: jest.fn(), findUnique: jest.fn() },
    networkMembership: { count: jest.fn() },
    journalEntry: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  const minio = {
    uploadImage: jest.fn().mockResolvedValue('new.png'),
    remove: jest.fn(),
    publicUrl: (key: string) => key,
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [NetworkController],
      providers: [
        NetworkService,
        PermissionService,
        { provide: PrismaService, useValue: prisma },
        { provide: MinioService, useValue: minio },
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
              // A visitor on a @Public() route: no account.
              if ((role as string) === 'VISITOR') return true;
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
    prisma.network.findFirst.mockResolvedValue(row);
    prisma.network.create.mockResolvedValue(row);
    prisma.network.update.mockResolvedValue(row);
    prisma.network.delete.mockResolvedValue(row);
    prisma.commune.count.mockResolvedValue(0);
    prisma.commune.findUnique.mockResolvedValue({
      id: 11,
      latitude: 43.6,
      longitude: 3.9,
    });
    prisma.networkMembership.count.mockResolvedValue(0);
    prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) =>
      fn(prisma),
    );
  });

  const http = () => request(app.getHttpServer());
  const post = (role: string) =>
    http()
      .post('/network')
      .set('x-role', role)
      .field('name', 'Réseau')
      .attach('file', png, 'logo.png');
  const put = (role: string) =>
    http().put('/network/3').set('x-role', role).field('name', 'Réseau');
  const del = (role: string) => http().delete('/network/3').set('x-role', role);

  it('refuses an account without right on POST, PUT and DELETE, and writes nothing', async () => {
    await post('NONE').expect(403);
    await put('NONE').expect(403);
    await del('NONE').expect(403);
    expect(minio.uploadImage).not.toHaveBeenCalled();
    expect(prisma.network.create).not.toHaveBeenCalled();
    expect(prisma.network.update).not.toHaveBeenCalled();
    expect(prisma.network.delete).not.toHaveBeenCalled();
  });

  it('lets a current referent edit but not create or delete', async () => {
    prisma.networkMembership.count.mockResolvedValue(1);
    await put('NONE').expect(200);
    await post('NONE').expect(403);
    await del('NONE').expect(403);
  });

  it('lets a regional admin act in their regions only', async () => {
    await put('REGIONAL_ADMIN').expect(403);
    prisma.commune.count.mockResolvedValue(1);
    await put('REGIONAL_ADMIN').expect(200);
    await del('REGIONAL_ADMIN').expect(204);
  });

  it('refuses to move a network to a commune outside the regions of the account', async () => {
    prisma.commune.findUnique.mockResolvedValue({
      id: 99,
      latitude: null,
      longitude: null,
    });
    const move = (role: string) => put(role).field('communeCode', '75056');
    prisma.networkMembership.count.mockResolvedValue(1); // referent of the network
    await move('NONE').expect(403);
    prisma.commune.count
      .mockResolvedValueOnce(1) // current commune: in their regions
      .mockResolvedValueOnce(0); // new commune: outside
    await move('REGIONAL_ADMIN').expect(403);
    expect(prisma.network.update).not.toHaveBeenCalled();
    await move('NATIONAL_ADMIN').expect(200);
  });

  it('lets a referent change `visible` but not `active` (A3, G3); admins change both', async () => {
    prisma.networkMembership.count.mockResolvedValue(1); // referent only: commune.count stays 0
    const res = await put('NONE').field('active', 'false').expect(403);
    expect((res.body as { code: string }).code).toBe('FIELD_NOT_ALLOWED');
    expect(prisma.network.update).not.toHaveBeenCalled();
    await put('NONE').field('active', 'true').expect(200); // unchanged value
    await put('NONE').field('visible', 'false').expect(200);

    prisma.commune.count.mockResolvedValue(1);
    await put('REGIONAL_ADMIN').field('active', 'false').expect(200);
    // Regional admin of another region, but referent of this network: a referent for `active`.
    prisma.commune.count.mockResolvedValue(0);
    prisma.networkMembership.count.mockResolvedValue(1);
    await put('REGIONAL_ADMIN').field('active', 'false').expect(403);
    await put('REGIONAL_ADMIN').field('visible', 'false').expect(200);
    await put('NATIONAL_ADMIN').field('active', 'false').expect(200);
  });

  it('writes the action log for an allowed write and nothing for a refused one', async () => {
    const actions = () =>
      prisma.journalEntry.create.mock.calls.map(
        (call: unknown[]) =>
          (call[0] as { data: { action: string } }).data.action,
      );
    await post('NATIONAL_ADMIN').expect(201);
    await http()
      .put('/network/3')
      .set('x-role', 'NATIONAL_ADMIN')
      .field('name', 'Autre nom')
      .expect(200);
    await del('NATIONAL_ADMIN').expect(204);
    expect(actions()).toEqual([
      'NETWORK_CREATED',
      'NETWORK_UPDATED',
      'NETWORK_DELETED',
    ]);

    // Only the names of the changed fields, and no line when nothing changes.
    expect(prisma.journalEntry.create.mock.calls[1]).toMatchObject([
      { data: { details: { changed: ['name'] } } },
    ]);
    prisma.journalEntry.create.mockClear();
    await put('NATIONAL_ADMIN').expect(200); // same name as the row
    expect(prisma.journalEntry.create).not.toHaveBeenCalled();
    await post('NONE').expect(403);
    await put('NONE').expect(403);
    await del('NONE').expect(403);
    prisma.network.findFirst.mockResolvedValue(null);
    await put('NATIONAL_ADMIN').expect(404);
    await del('NATIONAL_ADMIN').expect(404);
    prisma.network.findFirst.mockResolvedValue(row);
    prisma.network.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('taken', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await http()
      .put('/network/3')
      .set('x-role', 'NATIONAL_ADMIN')
      .field('name', 'Pris')
      .expect(409);
    expect(prisma.journalEntry.create).not.toHaveBeenCalled();
  });

  it('lets a regional admin create a network in a commune of their regions only', async () => {
    const withCommune = () =>
      post('REGIONAL_ADMIN').field('communeCode', '34172');
    await post('REGIONAL_ADMIN').expect(403); // no commune
    await withCommune().expect(403);
    prisma.commune.count.mockResolvedValue(1);
    await withCommune().expect(201);
    expect(prisma.network.create).toHaveBeenCalledTimes(1);
  });

  it('lets a national admin do everything', async () => {
    await post('NATIONAL_ADMIN').expect(201);
    await put('NATIONAL_ADMIN').expect(200);
    await del('NATIONAL_ADMIN').expect(204);
  });

  it('never finds a hidden network for a visitor, and checks q', async () => {
    const hidden = {
      ...row,
      name: 'Réseau caché',
      visible: false,
      active: true,
      commune: null,
    };
    // Rough stand-in for PostgreSQL; the exact where below is the real check of the scope.
    prisma.network.findMany.mockImplementation(
      ({ where }: { where: { AND: { OR?: { visible: boolean }[] }[] } }) =>
        Promise.resolve(
          where.AND[0].OR?.some((s) => s.visible) && !hidden.visible
            ? []
            : [hidden],
        ),
    );
    const search = (q: string) =>
      http().get('/network/page/1').query({ q }).set('x-role', 'VISITOR');

    const found = await search('caché').expect(200);
    expect(found.body).toMatchObject({ items: [], total: 0 });
    expect(prisma.network.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { AND: [{ OR: [{ visible: true, active: true }] }, {}] },
      }),
    );

    await search('a'.repeat(100)).expect(200);
    prisma.network.findMany.mockClear();
    await search('a'.repeat(101)).expect(400);
    await http()
      .get('/network/page/1')
      .query({ q: 'x', other: '1' })
      .set('x-role', 'VISITOR')
      .expect(400);
    expect(prisma.network.findMany).not.toHaveBeenCalled();
  });

  it('reads a hidden network for its linked referent or producer, and gives 404 to anyone else (#325)', async () => {
    // The where is the real check; the fake database answers by it.
    const linked = {
      memberships: {
        some: {
          userId: 7,
          validUntil: null,
          OR: [{ isReferent: true }, { isProducer: true }],
        },
      },
    };
    prisma.network.findFirst.mockImplementation(
      ({ where }: { where: { AND: { OR?: object[] }[] } }) =>
        Promise.resolve(
          where.AND[1].OR?.some((clause) => 'memberships' in clause)
            ? { ...row, visible: false, commune: null }
            : null,
        ),
    );
    const get = (role: string) => http().get('/network/3').set('x-role', role);

    await get('NONE').expect(200);
    expect(prisma.network.findFirst).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            { id: 3 },
            { OR: [{ visible: true, active: true }, { ...linked }] },
          ],
        },
      }),
    );
    // A visitor has no account: no membership clause, so the network stays hidden.
    await get('VISITOR').expect(404);
  });

  it('does not reach the controller when the session guard refuses (the 401 itself is tested in auth.http.spec.ts)', async () => {
    await http().post('/network').field('name', 'x').expect(403);
  });
});
