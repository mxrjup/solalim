import { INestApplication, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { setupApp } from '../app.setup';
import { MinioService } from '../minio/minio.service';
import { PrismaService } from '../prisma/prisma.service';
import { CHECK_TIMEOUT_MS, HealthController } from './health.controller';

describe('HealthController (HTTP)', () => {
  let app: INestApplication<App>;
  const prisma = { $queryRaw: jest.fn() };
  const minio = { isReady: jest.fn() };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: PrismaService, useValue: prisma },
        { provide: MinioService, useValue: minio },
      ],
    }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(() => app.close());
  beforeEach(() => jest.spyOn(Logger.prototype, 'warn').mockImplementation());
  afterEach(() => jest.restoreAllMocks());

  const http = () => request(app.getHttpServer());

  it('answers 200 when the database and the storage answer', async () => {
    prisma.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);
    minio.isReady.mockResolvedValue(true);
    await http()
      .get('/health')
      .expect(200)
      .expect({ status: 'ok', database: 'ok', storage: 'ok' });
  });

  it('answers 503 without the error message when the database fails', async () => {
    prisma.$queryRaw.mockRejectedValue(
      new Error('password authentication failed'),
    );
    minio.isReady.mockResolvedValue(true);
    const res = await http().get('/health').expect(503);
    expect(res.body).toEqual({
      status: 'error',
      database: 'error',
      storage: 'ok',
    });
    expect(JSON.stringify(res.body)).not.toContain('password');
  });

  it('answers 503 when the bucket is missing or the storage fails', async () => {
    prisma.$queryRaw.mockResolvedValue([]);
    minio.isReady.mockResolvedValue(false);
    await http()
      .get('/health')
      .expect(503)
      .expect({ status: 'error', database: 'ok', storage: 'error' });
    minio.isReady.mockRejectedValue(new Error('connect ECONNREFUSED'));
    await http()
      .get('/health')
      .expect(503)
      .expect({ status: 'error', database: 'ok', storage: 'error' });
  });

  it('answers 503 when both fail', async () => {
    prisma.$queryRaw.mockRejectedValue(new Error('down'));
    minio.isReady.mockRejectedValue(new Error('down'));
    await http()
      .get('/health')
      .expect(503)
      .expect({ status: 'error', database: 'error', storage: 'error' });
  });

  it(
    'answers 503 when a check hangs longer than the timeout',
    async () => {
      prisma.$queryRaw.mockReturnValue(new Promise(() => {}));
      minio.isReady.mockResolvedValue(true);
      const started = Date.now();
      await http()
        .get('/health')
        .expect(503)
        .expect({ status: 'error', database: 'error', storage: 'ok' });
      expect(Date.now() - started).toBeGreaterThanOrEqual(
        CHECK_TIMEOUT_MS - 50,
      );
    },
    CHECK_TIMEOUT_MS + 5000,
  );
});
