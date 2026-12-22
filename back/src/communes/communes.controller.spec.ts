import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { setupApp } from '../app.setup';
import { PrismaService } from '../prisma/prisma.service';
import { CommunesController, SEARCH_LIMIT } from './communes.controller';

describe('CommunesController (HTTP)', () => {
  let app: INestApplication<App>;
  const prisma = { commune: { findMany: jest.fn() } };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [CommunesController],
      providers: [{ provide: PrismaService, useValue: prisma }],
    }).compile();
    app = module.createNestApplication();
    setupApp(app);
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => prisma.commune.findMany.mockReset().mockResolvedValue([]));

  const http = () => request(app.getHttpServer());

  it('answers 400 to a NUL character, before the database (#387)', async () => {
    await http().get('/communes?q=a%00b').expect(400);
    expect(prisma.commune.findMany).not.toHaveBeenCalled();
  });

  it('searches by start of name, case ignored, or of INSEE code', async () => {
    const found = [
      {
        code: '34172',
        name: 'Montpellier',
        department: '34',
        region: { code: '76', name: 'Occitanie' },
      },
    ];
    prisma.commune.findMany.mockResolvedValue(found);

    await http().get('/communes?q=%20mont%20').expect(200).expect(found);

    expect(prisma.commune.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { name: { startsWith: 'mont', mode: 'insensitive' } },
            { code: { startsWith: 'MONT' } },
          ],
        },
        take: SEARCH_LIMIT,
      }),
    );
  });

  it('keeps the communes of the given regions only', async () => {
    await http().get('/communes?q=sa&region=76,75').expect(200);

    expect(prisma.commune.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          region: { code: { in: ['76', '75'] } },
        }) as object,
      }),
    );
  });

  it('refuses a malformed region list', async () => {
    await http().get('/communes?q=sa&region=76,').expect(400);
    await http().get('/communes?q=sa&region=abc').expect(400);
    await http().get('/communes?q=sa&region=76&region=75').expect(400);
    await http()
      .get(`/communes?q=sa&region=${Array(19).fill('76').join(',')}`)
      .expect(400);
    expect(prisma.commune.findMany).not.toHaveBeenCalled();
  });

  it('refuses a missing, too short or too long query', async () => {
    await http().get('/communes').expect(400);
    await http().get('/communes?q=m').expect(400);
    await http()
      .get(`/communes?q=${'a'.repeat(101)}`)
      .expect(400);
    expect(prisma.commune.findMany).not.toHaveBeenCalled();
  });
});
