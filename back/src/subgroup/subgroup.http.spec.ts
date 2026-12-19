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
import { PrismaService } from '../prisma/prisma.service';
import { SubgroupController } from './subgroup.controller';
import { SubgroupService } from './subgroup.service';

/** Real controller, services and guards; the account comes from a header. */
describe('Subgroup routes (HTTP, real guards)', () => {
  let app: INestApplication<App>;
  let parity = true;
  const prisma = {
    network: { findFirst: jest.fn() },
    networkSubgroup: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    networkMembership: { count: jest.fn() },
    commune: { count: jest.fn() },
    journalEntry: { create: jest.fn() },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  };
  const subgroup = { id: 4, networkId: 2, name: 'Marché du jeudi' };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [SubgroupController],
      providers: [
        SubgroupService,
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
    prisma.networkSubgroup.findUnique.mockResolvedValue(subgroup);
    prisma.networkSubgroup.create.mockResolvedValue(subgroup);
    prisma.networkSubgroup.update.mockResolvedValue(subgroup);
    prisma.networkSubgroup.findMany.mockResolvedValue([subgroup]);
    prisma.networkMembership.count.mockResolvedValue(0);
    prisma.commune.count.mockResolvedValue(0);
  });

  const http = () => request(app.getHttpServer());
  const call = (
    method: 'get' | 'post' | 'put' | 'delete',
    path: string,
    role: string,
    body?: object,
  ) =>
    http()
      [method](path)
      .set('x-role', role)
      .set('Origin', 'http://localhost')
      .send(body);

  it('is hidden like an unknown route while the parity flag is off', async () => {
    parity = false;
    await call('get', '/network/2/subgroup', 'NATIONAL_ADMIN').expect(404);
    await call('post', '/network/2/subgroup', 'NATIONAL_ADMIN', {
      name: 'a',
    }).expect(404);
    await call('put', '/subgroup/4', 'NATIONAL_ADMIN', { name: 'a' }).expect(
      404,
    );
    await call('delete', '/subgroup/4', 'NATIONAL_ADMIN').expect(404);
    expect(prisma.networkSubgroup.create).not.toHaveBeenCalled();
  });

  it('lets a national admin create, rename and delete, with a journal line each time', async () => {
    await call('post', '/network/2/subgroup', 'NATIONAL_ADMIN', {
      name: '  Marché du jeudi ',
    }).expect(201);
    expect(prisma.networkSubgroup.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { networkId: 2, name: 'Marché du jeudi' },
      }),
    );
    await call('put', '/subgroup/4', 'NATIONAL_ADMIN', { name: 'Gare' }).expect(
      200,
    );
    await call('delete', '/subgroup/4', 'NATIONAL_ADMIN').expect(204);
    const actions = (prisma.journalEntry.create.mock.calls as unknown[][]).map(
      ([c]) => (c as { data: { action: string; targetId: number } }).data,
    );
    expect(actions).toEqual([
      expect.objectContaining({ action: 'SUBGROUP_CREATED', targetId: 4 }),
      expect.objectContaining({ action: 'SUBGROUP_UPDATED', targetId: 4 }),
      expect.objectContaining({ action: 'SUBGROUP_DELETED', targetId: 4 }),
    ]);
  });

  it('refuses an empty or too long name', async () => {
    await call('post', '/network/2/subgroup', 'NATIONAL_ADMIN', {
      name: '   ',
    }).expect(400);
    await call('put', '/subgroup/4', 'NATIONAL_ADMIN', {
      name: 'x'.repeat(101),
    }).expect(400);
    await call('post', '/network/2/subgroup', 'NATIONAL_ADMIN', {
      name: 'a',
      networkId: 3,
    }).expect(400);
    expect(prisma.networkSubgroup.create).not.toHaveBeenCalled();
  });

  it('lets a referent of the network write, and refuses anyone else', async () => {
    prisma.networkMembership.count.mockResolvedValue(1);
    await call('post', '/network/2/subgroup', 'NONE', { name: 'a' }).expect(
      201,
    );
    prisma.networkMembership.count.mockResolvedValue(0);
    await call('post', '/network/2/subgroup', 'NONE', { name: 'a' }).expect(
      403,
    );
    await call('put', '/subgroup/4', 'NONE', { name: 'a' }).expect(403);
    await call('delete', '/subgroup/4', 'NONE').expect(403);
    // A regional admin acts only in their regions.
    prisma.commune.count.mockResolvedValue(1);
    await call('put', '/subgroup/4', 'REGIONAL_ADMIN', { name: 'a' }).expect(
      200,
    );
    prisma.commune.count.mockResolvedValue(0);
    await call('put', '/subgroup/4', 'REGIONAL_ADMIN', { name: 'a' }).expect(
      403,
    );
  });

  it('answers 404 for a network the caller cannot see or an unknown subgroup', async () => {
    prisma.network.findFirst.mockResolvedValue(null);
    await call('get', '/network/2/subgroup', 'NATIONAL_ADMIN').expect(404);
    await call('post', '/network/2/subgroup', 'NATIONAL_ADMIN', {
      name: 'a',
    }).expect(404);
    // Same text as an unknown subgroup: the answer does not tell a hidden network.
    const hidden = await call('put', '/subgroup/4', 'NATIONAL_ADMIN', {
      name: 'a',
    }).expect(404);
    expect((hidden.body as { message: string }).message).toBe(
      'Subgroup not found',
    );
    await call('delete', '/subgroup/4', 'NATIONAL_ADMIN').expect(404);
    prisma.networkSubgroup.findUnique.mockResolvedValue(null);
    await call('put', '/subgroup/4', 'NATIONAL_ADMIN', { name: 'a' }).expect(
      404,
    );
  });

  it('answers 409 SUBGROUP_NAME_TAKEN for a name already used in the network', async () => {
    prisma.networkSubgroup.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    const res = await call('post', '/network/2/subgroup', 'NATIONAL_ADMIN', {
      name: 'a',
    }).expect(409);
    expect((res.body as { code: string }).code).toBe('SUBGROUP_NAME_TAKEN');
  });

  it('answers 409 SUBGROUP_NOT_EMPTY while a current membership uses the subgroup', async () => {
    prisma.networkMembership.count.mockResolvedValue(2);
    const res = await call('delete', '/subgroup/4', 'NATIONAL_ADMIN').expect(
      409,
    );
    expect((res.body as { code: string }).code).toBe('SUBGROUP_NOT_EMPTY');
    expect(prisma.networkMembership.count).toHaveBeenCalledWith({
      where: { subgroupId: 4, validUntil: null },
    });
    expect(prisma.networkSubgroup.delete).not.toHaveBeenCalled();
    expect(prisma.journalEntry.create).not.toHaveBeenCalled();
    // The row is locked before the count.
    expect(prisma.$queryRaw).toHaveBeenCalled();
  });

  it('lists the subgroups for a manager or a member, and refuses a stranger', async () => {
    await call('get', '/network/2/subgroup', 'NATIONAL_ADMIN').expect(200, [
      subgroup,
    ]);
    // Not a referent (first count), but a current member (second count).
    prisma.networkMembership.count
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(1);
    await call('get', '/network/2/subgroup', 'NONE').expect(200);
    prisma.networkMembership.count.mockResolvedValue(0);
    await call('get', '/network/2/subgroup', 'NONE').expect(403);
  });
});
