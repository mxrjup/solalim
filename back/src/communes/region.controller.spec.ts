import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { setupApp } from '../app.setup';
import { IS_PUBLIC } from '../auth/public.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { RegionController } from './region.controller';

describe('RegionController (HTTP)', () => {
  let app: INestApplication<App>;
  const prisma = { region: { findMany: jest.fn() } };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [RegionController],
      providers: [{ provide: PrismaService, useValue: prisma }],
    }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
  });
  afterAll(() => app.close());

  it('lists the regions by name, public, with the RegionDto shape', async () => {
    prisma.region.findMany.mockResolvedValue([
      {
        id: 5,
        code: '76',
        name: 'Occitanie',
        open: true,
        openedAt: new Date('2027-01-04T00:00:00Z'),
      },
    ]);

    await request(app.getHttpServer())
      .get('/region')
      .expect(200)
      .expect([
        {
          id: 5,
          code: '76',
          name: 'Occitanie',
          open: true,
          openedAt: '2027-01-04T00:00:00.000Z',
        },
      ]);
    expect(prisma.region.findMany).toHaveBeenCalledWith({
      orderBy: { name: 'asc' },
    });
    const handler = Object.getOwnPropertyDescriptor(
      RegionController.prototype,
      'list',
    )?.value as object;
    expect(Reflect.getMetadata(IS_PUBLIC, handler)).toBe(true);
  });
});
