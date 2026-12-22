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
import { MessageController } from './message.controller';
import { MessageService } from './message.service';

/** Real controller, services and guards; the account comes from headers. */
describe('Message routes (HTTP, real guards)', () => {
  let app: INestApplication<App>;
  let parity = true;
  // What the membership counts answer for the account: referent, producer, any current member.
  let is = { referent: false, producer: false, member: false };
  const prisma = {
    network: { findFirst: jest.fn() },
    message: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    networkMembership: { count: jest.fn() },
    commune: { count: jest.fn() },
    journalEntry: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  const date = new Date('2026-12-01T10:00:00.000Z');
  const message = {
    id: 4,
    networkId: 2,
    authorId: 7,
    title: 'Retrait',
    text: 'Jeudi à 18 h',
    createdAt: date,
    updatedAt: date,
  };
  const body = { networkId: 2, title: 'Retrait', text: 'Jeudi à 18 h' };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [MessageController],
      providers: [
        MessageService,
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
    is = { referent: false, producer: false, member: false };
    prisma.$transaction.mockImplementation((work: (tx: unknown) => unknown) =>
      work(prisma),
    );
    prisma.network.findFirst.mockResolvedValue({ id: 2, communeId: 9 });
    prisma.networkMembership.count.mockImplementation(
      ({ where }: { where: { isReferent?: boolean; isProducer?: boolean } }) =>
        Promise.resolve(
          Number(
            where.isReferent
              ? is.referent
              : where.isProducer
                ? is.producer
                : is.member,
          ),
        ),
    );
    prisma.commune.count.mockResolvedValue(0);
    prisma.message.findUnique.mockResolvedValue(message);
    prisma.message.findMany.mockResolvedValue([message]);
    prisma.message.create.mockResolvedValue(message);
    prisma.message.update.mockResolvedValue(message);
  });

  const http = () => request(app.getHttpServer());
  const call = (
    method: 'get' | 'post' | 'put' | 'delete',
    path: string,
    role = 'NONE',
    payload?: object,
  ) =>
    http()
      [method](path)
      .set('x-role', role)
      .set('Origin', 'http://localhost')
      .send(payload);

  it('is hidden like an unknown route while the parity flag is off', async () => {
    parity = false;
    await call('get', '/message', 'NATIONAL_ADMIN').expect(404);
    await call('post', '/message', 'NATIONAL_ADMIN', body).expect(404);
    await call('put', '/message/4', 'NATIONAL_ADMIN', body).expect(404);
    await call('delete', '/message/4', 'NATIONAL_ADMIN').expect(404);
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  describe('write', () => {
    it('lets a national admin write to everybody, with a journal line and ISO dates', async () => {
      prisma.message.create.mockResolvedValue({ ...message, networkId: null });
      const res = await call('post', '/message', 'NATIONAL_ADMIN', {
        ...body,
        networkId: null,
      }).expect(201);
      expect(res.body).toEqual({
        ...message,
        networkId: null,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-01T10:00:00.000Z',
      });
      expect(prisma.message.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            networkId: null,
            authorId: 7,
            title: 'Retrait',
            text: 'Jeudi à 18 h',
          },
        }),
      );
      expect(prisma.journalEntry.create).toHaveBeenCalledWith({
        data: {
          action: 'MESSAGE_CREATED',
          authorId: 7,
          targetType: 'Message',
          targetId: 4,
        },
      });
    });

    it('refuses a message to everybody from anyone but a national admin', async () => {
      is.referent = true;
      for (const role of ['NONE', 'REGIONAL_ADMIN'])
        await call('post', '/message', role, {
          ...body,
          networkId: null,
        }).expect(403);
      expect(prisma.message.create).not.toHaveBeenCalled();
    });

    it('lets a referent and a producer write in their network, not a buyer', async () => {
      is.referent = true;
      await call('post', '/message', 'NONE', body).expect(201);
      is = { referent: false, producer: true, member: true };
      await call('post', '/message', 'NONE', body).expect(201);
      is = { referent: false, producer: false, member: true };
      await call('post', '/message', 'NONE', body).expect(403);
      expect(prisma.message.create).toHaveBeenCalledTimes(2);
    });

    it('lets a regional admin write in the networks of their region only', async () => {
      prisma.commune.count.mockResolvedValue(1);
      await call('post', '/message', 'REGIONAL_ADMIN', body).expect(201);
      await call('post', '/message', 'REGIONAL_ADMIN', {
        ...body,
        networkId: null,
      }).expect(403);
      prisma.commune.count.mockResolvedValue(0);
      await call('post', '/message', 'REGIONAL_ADMIN', body).expect(403);
    });

    it('looks for the network in the scope of the account and counts current memberships only', async () => {
      is.referent = true;
      await call('post', '/message', 'NONE', body).expect(201);
      expect(prisma.network.findFirst).toHaveBeenCalledWith({
        where: {
          AND: [
            { id: 2 },
            {
              OR: [
                { visible: true, active: true },
                {
                  memberships: {
                    some: {
                      userId: 7,
                      validUntil: null,
                      OR: [{ isReferent: true }, { isProducer: true }],
                    },
                  },
                },
              ],
            },
          ],
        },
        select: { id: true, communeId: true },
      });
      is = { referent: false, producer: true, member: true };
      await call('post', '/message', 'NONE', body).expect(201);
      expect(prisma.networkMembership.count).toHaveBeenLastCalledWith({
        where: { userId: 7, networkId: 2, validUntil: null, isProducer: true },
      });
    });

    it('answers 404 for a network the caller cannot see, and 404 when it disappears meanwhile', async () => {
      prisma.network.findFirst.mockResolvedValue(null);
      await call('post', '/message', 'NATIONAL_ADMIN', body).expect(404);
      prisma.network.findFirst.mockResolvedValue({ id: 2, communeId: 9 });
      prisma.message.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('gone', {
          code: 'P2003',
          clientVersion: 'test',
        }),
      );
      await call('post', '/message', 'NATIONAL_ADMIN', body).expect(404);
    });

    it('answers 400 for a text the column refuses although the DTO took it (emoji)', async () => {
      is.referent = true;
      prisma.message.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('too long', {
          code: 'P2000',
          clientVersion: 'test',
        }),
      );
      await call('post', '/message', 'NONE', body).expect(400);
    });

    it('validates the body: length, empty text, missing or unknown fields', async () => {
      const bad = [
        { ...body, text: 'a'.repeat(281) },
        { ...body, title: 'a'.repeat(101) },
        { ...body, text: '   ' },
        { title: 'a', text: 'b' },
        { ...body, networkId: 0 },
        { ...body, html: true },
      ];
      for (const payload of bad)
        await call('post', '/message', 'NATIONAL_ADMIN', payload).expect(400);
      await call('post', '/message', 'NATIONAL_ADMIN', {
        ...body,
        text: 'a'.repeat(280),
      }).expect(201);
      // The network of a message never changes.
      await call('put', '/message/4', 'NATIONAL_ADMIN', body).expect(400);
    });
  });

  describe('change', () => {
    const edit = { title: 'Nouveau', text: 'Texte' };

    it('lets a manager change and delete any message, with a journal line', async () => {
      is.referent = true;
      await call('put', '/message/4', 'NONE', edit).expect(200);
      await call('delete', '/message/4', 'NONE').expect(204);
      expect(prisma.message.delete).toHaveBeenCalledWith({ where: { id: 4 } });
      expect(prisma.journalEntry.create).toHaveBeenCalledWith({
        data: {
          action: 'MESSAGE_UPDATED',
          authorId: 7,
          targetType: 'Message',
          targetId: 4,
        },
      });
      expect(prisma.journalEntry.create).toHaveBeenCalledWith({
        data: {
          action: 'MESSAGE_DELETED',
          authorId: 7,
          targetType: 'Message',
          targetId: 4,
        },
      });
    });

    it('lets a producer change only their own message', async () => {
      is = { referent: false, producer: true, member: true };
      await call('put', '/message/4', 'NONE', edit).expect(200);
      expect(prisma.message.update).toHaveBeenCalledWith({
        where: { id: 4 },
        data: edit,
        select: expect.any(Object) as object,
      });
      prisma.message.update.mockClear();
      prisma.journalEntry.create.mockClear();
      prisma.message.findUnique.mockResolvedValue({ ...message, authorId: 99 });
      await call('put', '/message/4', 'NONE', edit).expect(403);
      await call('delete', '/message/4', 'NONE').expect(403);
      expect(prisma.message.update).not.toHaveBeenCalled();
      expect(prisma.message.delete).not.toHaveBeenCalled();
      expect(prisma.journalEntry.create).not.toHaveBeenCalled();
    });

    it('takes the right away from an author who is no longer a producer', async () => {
      is = { referent: false, producer: false, member: true };
      await call('delete', '/message/4', 'NONE').expect(403);
      expect(prisma.message.delete).not.toHaveBeenCalled();
    });

    it('keeps a message to everybody for the national admin', async () => {
      prisma.message.findUnique.mockResolvedValue({
        ...message,
        networkId: null,
      });
      is.referent = true;
      await call('put', '/message/4', 'NONE', edit).expect(403);
      await call('delete', '/message/4', 'REGIONAL_ADMIN').expect(403);
      await call('delete', '/message/4', 'NATIONAL_ADMIN').expect(204);
    });

    it('answers 404 for an unknown message, a hidden network or a message deleted meanwhile', async () => {
      prisma.message.findUnique.mockResolvedValue(null);
      await call('delete', '/message/4', 'NATIONAL_ADMIN').expect(404);
      prisma.message.findUnique.mockResolvedValue(message);
      prisma.network.findFirst.mockResolvedValue(null);
      await call('put', '/message/4', 'NATIONAL_ADMIN', edit).expect(404);
      prisma.network.findFirst.mockResolvedValue({ id: 2, communeId: 9 });
      prisma.message.delete.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('gone', {
          code: 'P2025',
          clientVersion: 'test',
        }),
      );
      await call('delete', '/message/4', 'NATIONAL_ADMIN').expect(404);
    });

    it('refuses an id that is not a positive integer', async () => {
      await call('put', '/message/0', 'NATIONAL_ADMIN', edit).expect(400);
      await call('delete', '/message/abc', 'NATIONAL_ADMIN').expect(400);
    });
  });

  describe('read', () => {
    it('lists the messages to everybody and those of the networks the caller belongs to', async () => {
      await call('get', '/message').expect(200);
      expect(prisma.message.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              { networkId: null },
              {
                // The hidden networks stay out, as with `networkId` (404).
                network: {
                  AND: [
                    {
                      OR: [
                        { visible: true, active: true },
                        {
                          memberships: {
                            some: {
                              userId: 7,
                              validUntil: null,
                              OR: [{ isReferent: true }, { isProducer: true }],
                            },
                          },
                        },
                      ],
                    },
                    {
                      memberships: {
                        some: {
                          userId: 7,
                          validUntil: null,
                          OR: [
                            { isBuyer: true },
                            { isRegulator: true },
                            { isProducer: true },
                            { isReferent: true },
                          ],
                        },
                      },
                    },
                  ],
                },
              },
            ],
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 100,
        }),
      );
    });

    it('lists one network, with the messages to everybody, for a member or a manager only', async () => {
      is.member = true;
      await call('get', '/message?networkId=2').expect(200);
      expect(prisma.message.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { OR: [{ networkId: null }, { networkId: 2 }] },
        }),
      );
      // A candidate alone is not a member: the count asks for a reading role.
      expect(prisma.networkMembership.count).toHaveBeenLastCalledWith({
        where: {
          userId: 7,
          networkId: 2,
          validUntil: null,
          OR: [
            { isBuyer: true },
            { isRegulator: true },
            { isProducer: true },
            { isReferent: true },
          ],
        },
      });
      is.member = false;
      await call('get', '/message?networkId=2').expect(403);
      await call('get', '/message?networkId=2', 'NATIONAL_ADMIN').expect(200);
      prisma.network.findFirst.mockResolvedValue(null);
      await call('get', '/message?networkId=2', 'NATIONAL_ADMIN').expect(404);
    });

    it('refuses a bad filter', async () => {
      await call('get', '/message?networkId=abc').expect(400);
      await call('get', '/message?networkId=0').expect(400);
      await call('get', '/message?other=1').expect(400);
    });

    it('needs a session', async () => {
      await http().get('/message').expect(403);
    });
  });
});
