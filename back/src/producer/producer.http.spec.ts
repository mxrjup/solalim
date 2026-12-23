import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { png } from 'test/images';
import { setupApp } from '../app.setup';
import type { AuthRequest, AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { WriteRightsGuard } from '../auth/write-rights.guard';
import { MinioService } from '../minio/minio.service';
import { PrismaService } from '../prisma/prisma.service';
import { ProducerController } from './producer.controller';
import { ProducerService } from './producer.service';

/** Real controller, services and guards; the account (id 7) comes from a header. */
describe('Producer routes (HTTP, real guards)', () => {
  let app: INestApplication<App>;
  let parity = true;
  let is: { producer: boolean; referent: boolean };
  const prisma = {
    user: { findMany: jest.fn(), findFirst: jest.fn() },
    producerProfile: {
      upsert: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
    },
    networkMembership: { findMany: jest.fn(), count: jest.fn() },
    network: { count: jest.fn() },
    product: { count: jest.fn() },
    commune: { count: jest.fn() },
    journalEntry: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  const minio = {
    publicUrl: (key: string) => `/img/${key}`,
    uploadImage: jest.fn(),
    remove: jest.fn(),
  };
  const row = {
    id: 9,
    firstName: 'Ana',
    lastName: 'Roy',
    producerProfile: {
      description: '<p>Bio</p>',
      imageKey: 'a.png',
      latitude: 48.85,
      longitude: 2.29,
    },
    memberships: [{ network: { id: 2, name: 'Les Paniers' } }],
  };
  const dto = {
    id: 9,
    firstName: 'Ana',
    lastName: 'Roy',
    description: '<p>Bio</p>',
    imageUrl: '/img/a.png',
    latitude: 48.85,
    longitude: 2.29,
    networks: [{ id: 2, name: 'Les Paniers' }],
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ProducerController],
      providers: [
        ProducerService,
        PermissionService,
        { provide: PrismaService, useValue: prisma },
        { provide: MinioService, useValue: minio },
        { provide: ConfigService, useValue: { get: () => parity } },
        {
          // Stands for the session guard: no header = no session.
          provide: APP_GUARD,
          useValue: {
            canActivate: (context: {
              switchToHttp: () => { getRequest: () => AuthRequest };
            }) => {
              const req = context.switchToHttp().getRequest();
              const role = req.headers['x-role'] as string | undefined;
              if (!role) return false;
              if (role === 'VISITOR') return true;
              req.user = {
                id: Number(req.headers['x-id'] ?? 7),
                globalRole: role,
              } as AuthUser;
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
    is = { producer: true, referent: false };
    prisma.user.findFirst.mockResolvedValue(row);
    prisma.user.findMany.mockResolvedValue([row]);
    prisma.networkMembership.findMany.mockImplementation(() =>
      Promise.resolve(
        is.producer ? [{ network: { id: 2, communeId: 4 } }] : [],
      ),
    );
    prisma.networkMembership.count.mockImplementation(() =>
      Promise.resolve(Number(is.referent)),
    );
    prisma.commune.count.mockResolvedValue(0);
    prisma.$transaction.mockImplementation((work: (tx: unknown) => unknown) =>
      work(prisma),
    );
    prisma.producerProfile.upsert.mockResolvedValue({});
    prisma.producerProfile.findUnique.mockResolvedValue({
      imageKey: 'old.png',
    });
    prisma.producerProfile.count.mockResolvedValue(0);
    prisma.network.count.mockResolvedValue(0);
    prisma.product.count.mockResolvedValue(0);
    minio.uploadImage.mockResolvedValue('new.png');
    minio.remove.mockResolvedValue(undefined);
  });

  const firstArg = (fn: jest.Mock) => (fn.mock.calls as unknown[][])[0]?.[0];

  const put = (body: object, id = 9, as = 'NONE', accountId = 7) =>
    request(app.getHttpServer())
      .put(`/producer/${id}/profile`)
      .set('x-role', as)
      .set('x-id', String(accountId))
      .set('Origin', 'http://localhost')
      .send(body);

  it('is hidden like an unknown route while the parity flag is off', async () => {
    parity = false;
    await request(app.getHttpServer())
      .get('/producer/9')
      .set('x-role', 'VISITOR')
      .expect(404);
    await request(app.getHttpServer())
      .get('/producer/map')
      .set('x-role', 'VISITOR')
      .expect(404);
  });

  describe('reading (public)', () => {
    it('gives the profile of a producer, without contact data', async () => {
      const res = await request(app.getHttpServer())
        .get('/producer/9')
        .set('x-role', 'VISITOR')
        .expect(200);
      expect(res.body).toEqual(dto);
      // A visitor sees the visible and active networks only.
      expect(firstArg(prisma.user.findFirst)).toMatchObject({
        where: {
          id: 9,
          memberships: {
            some: {
              isProducer: true,
              validUntil: null,
              network: { OR: [{ visible: true, active: true }] },
            },
          },
        },
      });
    });

    it('gives the same map to a logged-in account', async () => {
      await request(app.getHttpServer())
        .get('/producer/map')
        .set('x-role', 'NONE')
        .set('x-id', '7')
        .expect(200);
      expect(firstArg(prisma.user.findMany)).toMatchObject({
        where: {
          memberships: {
            some: { network: { visible: true, active: true } },
          },
        },
      });
    });

    it('gives a logged-in account the networks of its perimeter too', async () => {
      await request(app.getHttpServer())
        .get('/producer/9')
        .set('x-role', 'NONE')
        .set('x-id', '7')
        .expect(200);
      expect(firstArg(prisma.user.findFirst)).toMatchObject({
        where: {
          memberships: {
            some: {
              network: {
                OR: [
                  { visible: true, active: true },
                  {
                    memberships: {
                      some: expect.objectContaining({ userId: 7 }) as object,
                    },
                  },
                ],
              },
            },
          },
        },
      });
    });

    it('answers 404 for an account that is no producer of a visible network', async () => {
      prisma.user.findFirst.mockResolvedValue(null);
      await request(app.getHttpServer())
        .get('/producer/9')
        .set('x-role', 'VISITOR')
        .expect(404);
    });

    it('gives an empty profile to a producer who wrote nothing', async () => {
      prisma.user.findFirst.mockResolvedValue({
        ...row,
        producerProfile: null,
      });
      const res = await request(app.getHttpServer())
        .get('/producer/9')
        .set('x-role', 'VISITOR')
        .expect(200);
      expect(res.body).toMatchObject({
        description: '',
        imageUrl: null,
        latitude: null,
        longitude: null,
      });
    });

    it('lists the producers that have a position, on the map', async () => {
      const res = await request(app.getHttpServer())
        .get('/producer/map')
        .set('x-role', 'VISITOR')
        .expect(200);
      expect(res.body).toEqual([{ ...dto, description: undefined }]);
      expect(firstArg(prisma.user.findMany)).toMatchObject({
        where: {
          active: true,
          producerProfile: {
            is: { latitude: { not: null }, longitude: { not: null } },
          },
        },
      });
    });

    it('leaves out a producer whose position was cleared meanwhile', async () => {
      prisma.user.findMany.mockResolvedValue([
        { ...row, producerProfile: { ...row.producerProfile, latitude: null } },
      ]);
      const res = await request(app.getHttpServer())
        .get('/producer/map')
        .set('x-role', 'VISITOR')
        .expect(200);
      expect(res.body).toEqual([]);
    });
  });

  describe('writing the profile', () => {
    it('asks for a session', async () => {
      await request(app.getHttpServer())
        .put('/producer/9/profile')
        .set('Origin', 'http://localhost')
        .send({ description: 'x' })
        .expect(403);
      expect(prisma.producerProfile.upsert).not.toHaveBeenCalled();
    });

    it('lets a producer write their own profile, and cleans the text', async () => {
      await put(
        {
          description: '<p>Bio</p><script>x()</script>',
          plusCode: '8FW4V75V+8Q',
        },
        9,
        'NONE',
        9,
      ).expect(200);
      const { create, update } = firstArg(prisma.producerProfile.upsert) as {
        create: { userId: number; latitude: number; longitude: number };
        update: { description: string; latitude: number; longitude: number };
      };
      expect(create.userId).toBe(9);
      expect(update.description).toBe('<p>Bio</p>');
      // 8FW4V75V+8Q: the Eiffel Tower.
      expect(update.latitude).toBeCloseTo(48.8584, 3);
      expect(update.longitude).toBeCloseTo(2.2944, 3);
      expect(create.latitude).toBe(update.latitude);
    });

    it('lets the referent of a network of the producer write it (G17)', async () => {
      is.referent = true;
      await put({ latitude: 43.6, longitude: 3.87 }).expect(200);
      expect(prisma.producerProfile.upsert).toHaveBeenCalled();
      // The log tells who wrote the position, and the names of the fields only.
      expect(prisma.journalEntry.create).toHaveBeenCalledWith({
        data: {
          action: 'PRODUCER_PROFILE_UPDATED',
          authorId: 7,
          targetType: 'User',
          targetId: 9,
          details: { changed: ['position'] },
        },
      });
    });

    it('logs the text and the position of one write, and nothing for an empty write', async () => {
      prisma.producerProfile.findUnique.mockResolvedValue({
        description: 'Old',
        latitude: 43.6,
        longitude: 3.87,
      });
      await put({ description: 'Bio', plusCode: null }, 9, 'NONE', 9).expect(
        200,
      );
      expect(prisma.journalEntry.create).toHaveBeenLastCalledWith({
        data: expect.objectContaining({
          details: { changed: ['description', 'position'] },
        }) as unknown,
      });
      prisma.journalEntry.create.mockClear();
      await put({}, 9, 'NONE', 9).expect(200);
      expect(prisma.journalEntry.create).not.toHaveBeenCalled();
    });

    it('logs what changes, not what the form sends', async () => {
      prisma.producerProfile.findUnique.mockResolvedValue({
        description: 'Same',
        latitude: 43.6,
        longitude: 3.87,
      });
      // The page always sends the text: only the position moves.
      await put(
        { description: 'Same', latitude: 44, longitude: 3.87 },
        9,
        'NONE',
        9,
      ).expect(200);
      expect(prisma.journalEntry.create).toHaveBeenLastCalledWith({
        data: expect.objectContaining({
          details: { changed: ['position'] },
        }) as unknown,
      });
      prisma.journalEntry.create.mockClear();
      // The same text and the same position: no line.
      await put(
        { description: 'Same', latitude: 43.6, longitude: 3.87 },
        9,
        'NONE',
        9,
      ).expect(200);
      expect(prisma.journalEntry.create).not.toHaveBeenCalled();
      // A producer without a profile yet: an empty text is no change.
      prisma.producerProfile.findUnique.mockResolvedValue(null);
      await put({ description: '' }, 9, 'NONE', 9).expect(200);
      expect(prisma.journalEntry.create).not.toHaveBeenCalled();
    });

    it('lets a national admin write it', async () => {
      await put({ description: 'Bio' }, 9, 'NATIONAL_ADMIN').expect(200);
    });

    it('answers 404, not 403, to an account that may not write it (nobody learns who is a producer)', async () => {
      await put({ description: 'Bio' }).expect(404);
      expect(prisma.producerProfile.upsert).not.toHaveBeenCalled();
    });

    it('answers 404 for an account that is no producer', async () => {
      is.producer = false;
      await put({ description: 'Bio' }, 9, 'NATIONAL_ADMIN').expect(404);
    });

    it('clears the position with null, and leaves the text when it is not sent', async () => {
      await put({ latitude: null, longitude: null }, 9, 'NONE', 9).expect(200);
      expect(prisma.producerProfile.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          update: { description: undefined, latitude: null, longitude: null },
        }),
      );
    });

    it('clears the position with a null Plus Code', async () => {
      await put({ plusCode: null }, 9, 'NONE', 9).expect(200);
      expect(prisma.producerProfile.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          update: { description: undefined, latitude: null, longitude: null },
        }),
      );
    });

    it('lets the referent of the second network of a producer write the profile', async () => {
      prisma.networkMembership.findMany.mockResolvedValue([
        { network: { id: 2, communeId: 4 } },
        { network: { id: 3, communeId: 5 } },
      ]);
      // Not a referent of the first network, referent of the second.
      prisma.networkMembership.count
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(1);
      await put({ description: 'Bio' }).expect(200);
      expect(prisma.networkMembership.count).toHaveBeenCalledTimes(2);
      expect(prisma.producerProfile.upsert).toHaveBeenCalled();
    });

    it('refuses a bad position', async () => {
      const bad = [
        { plusCode: 'nope' },
        { plusCode: 'V75V+8Q' },
        { plusCode: '8FW4V75V+8Q', latitude: 1, longitude: 2 },
        { latitude: 1 },
        { latitude: null, longitude: 2 },
        { latitude: 91, longitude: 2 },
        { latitude: 1, longitude: 181 },
        { latitude: '1', longitude: 2 },
      ];
      for (const body of bad) await put(body, 9, 'NONE', 9).expect(400);
      expect(prisma.producerProfile.upsert).not.toHaveBeenCalled();
    });

    it('refuses a null text, a text that is too long, and a field that is not in the contract', async () => {
      await put({ description: null }, 9, 'NONE', 9).expect(400);
      await put({ description: 'a'.repeat(20_001) }, 9, 'NONE', 9).expect(400);
      await put({ imageKey: 'x.png' }, 9, 'NONE', 9).expect(400);
    });
  });

  describe('image', () => {
    const send = (accountId: number, file: Buffer = png) =>
      request(app.getHttpServer())
        .post('/producer/9/image')
        .set('x-role', 'NONE')
        .set('x-id', String(accountId))
        .set('Origin', 'http://localhost')
        .attach('image', file, 'a.png');

    it('replaces the image and removes the old one', async () => {
      await send(9).expect(201);
      expect(prisma.producerProfile.upsert).toHaveBeenCalledWith({
        where: { userId: 9 },
        create: { userId: 9, imageKey: 'new.png' },
        update: { imageKey: 'new.png' },
      });
      expect(minio.remove).toHaveBeenCalledWith('old.png');
      expect(prisma.journalEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          action: 'PRODUCER_PROFILE_UPDATED',
          details: { changed: ['image'] },
        }) as unknown,
      });
    });

    it('keeps the old object when a network or a profile still uses it', async () => {
      prisma.network.count.mockResolvedValue(1);
      await send(9).expect(201);
      expect(minio.remove).not.toHaveBeenCalled();
    });

    it('keeps the old object when a product still uses it', async () => {
      prisma.product.count.mockResolvedValue(1);
      await send(9).expect(201);
      expect(minio.remove).not.toHaveBeenCalled();
    });

    it('removes the new object when the write fails', async () => {
      prisma.producerProfile.upsert.mockRejectedValue(new Error('down'));
      await send(9).expect(500);
      expect(minio.remove).toHaveBeenCalledWith('new.png');
    });

    it('refuses a file that is not an image, and an account without the right', async () => {
      await send(9, Buffer.from('not an image')).expect(400);
      await send(8).expect(404);
      expect(minio.uploadImage).not.toHaveBeenCalled();
    });
  });
});
