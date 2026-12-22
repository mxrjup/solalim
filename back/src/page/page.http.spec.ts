import { INestApplication } from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { Prisma } from '../../generated/prisma/client';
import { setupApp } from '../app.setup';
import type { AuthRequest, AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { IS_PUBLIC } from '../auth/public.decorator';
import { WriteRightsGuard } from '../auth/write-rights.guard';
import { PrismaService } from '../prisma/prisma.service';
import { PageController } from './page.controller';
import { PageService } from './page.service';

/** Real controller, services and guards; the account comes from a header, a public route needs none. */
describe('Page routes (HTTP, real guards)', () => {
  let app: INestApplication<App>;
  let parity = true;
  const prisma = {
    contentPage: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      upsert: jest.fn(),
      delete: jest.fn(),
    },
    journalEntry: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  const page = {
    id: 3,
    slug: 'mentions-legales',
    title: 'Mentions légales',
    body: '<p>Texte</p>',
    updatedAt: new Date('2026-12-20T10:00:00Z'),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [PageController],
      providers: [
        PageService,
        PermissionService,
        { provide: PrismaService, useValue: prisma },
        { provide: ConfigService, useValue: { get: () => parity } },
        {
          provide: APP_GUARD,
          inject: [Reflector],
          useFactory: (reflector: Reflector) => ({
            canActivate: (context: {
              getHandler: () => () => void;
              getClass: () => object;
              switchToHttp: () => { getRequest: () => AuthRequest };
            }) => {
              const req = context.switchToHttp().getRequest();
              const role = req.headers['x-role'] as AuthUser['globalRole'];
              if (role) req.user = { id: 7, globalRole: role } as AuthUser;
              return (
                !!role ||
                !!reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
                  context.getHandler(),
                  context.getClass(),
                ])
              );
            },
          }),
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
    prisma.contentPage.findMany.mockResolvedValue([
      { slug: page.slug, title: page.title },
    ]);
    prisma.contentPage.findUnique.mockResolvedValue(page);
    prisma.contentPage.upsert.mockResolvedValue(page);
    prisma.contentPage.delete.mockResolvedValue({ id: 3 });
  });

  const http = () => request(app.getHttpServer());
  const write = (
    method: 'put' | 'delete',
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
    await http().get('/page').expect(404);
    await http().get('/page/accueil').expect(404);
    await write('put', '/page/accueil', 'NATIONAL_ADMIN', {
      title: 'a',
      body: '',
    }).expect(404);
    await write('delete', '/page/accueil', 'NATIONAL_ADMIN').expect(404);
    expect(prisma.contentPage.upsert).not.toHaveBeenCalled();
  });

  it('lets anyone, even without session, list and read a page', async () => {
    const list = await http().get('/page').expect(200);
    expect(list.body).toEqual([{ slug: page.slug, title: page.title }]);
    expect(prisma.contentPage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: {} }),
    );
    const read = await http().get('/page/mentions-legales').expect(200);
    expect(read.body).toMatchObject({ slug: page.slug, body: page.body });
    expect(prisma.contentPage.findUnique).toHaveBeenCalledWith({
      where: { slug: 'mentions-legales' },
      select: { slug: true, title: true, body: true, updatedAt: true },
    });
  });

  it('searches the title and the text, case ignored', async () => {
    await http().get('/page?q=%20Légales%20').expect(200);
    const contains = { contains: 'Légales', mode: 'insensitive' };
    expect(prisma.contentPage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { OR: [{ title: contains }, { body: contains }] },
      }),
    );
    prisma.contentPage.findMany.mockClear();
    await http().get('/page?q=50%25_').expect(200);
    const escaped = { contains: '50\\%\\_', mode: 'insensitive' };
    expect(prisma.contentPage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { OR: [{ title: escaped }, { body: escaped }] },
      }),
    );
    await http()
      .get(`/page?q=${'x'.repeat(101)}`)
      .expect(400);
  });

  it('answers 404 for an unknown page and 400 for a malformed slug', async () => {
    prisma.contentPage.findUnique.mockResolvedValue(null);
    await http().get('/page/inconnue').expect(404);
    await http().get('/page/Bad_Slug').expect(400);
    await http()
      .get(`/page/${'a'.repeat(81)}`)
      .expect(400);
  });

  it('lets a national admin save a cleaned text and delete, with a journal line each time', async () => {
    const saved = await write(
      'put',
      '/page/mentions-legales',
      'NATIONAL_ADMIN',
      {
        title: '  Mentions légales ',
        body: '<p>Texte<script>alert(1)</script></p>',
      },
    ).expect(200);
    expect(saved.body).not.toHaveProperty('id');
    const data = { title: 'Mentions légales', body: '<p>Texte</p>' };
    expect(prisma.contentPage.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { slug: 'mentions-legales' },
        create: { slug: 'mentions-legales', ...data },
        update: data,
      }),
    );
    await write('delete', '/page/mentions-legales', 'NATIONAL_ADMIN').expect(
      204,
    );
    const actions = (prisma.journalEntry.create.mock.calls as unknown[][]).map(
      ([c]) => (c as { data: object }).data,
    );
    expect(actions).toEqual([
      expect.objectContaining({ action: 'PAGE_SAVED', targetId: 3 }),
      expect.objectContaining({ action: 'PAGE_DELETED', targetId: 3 }),
    ]);
  });

  it('refuses a missing title, an unknown field or a too long text', async () => {
    await write('put', '/page/accueil', 'NATIONAL_ADMIN', {
      title: '  ',
      body: '',
    }).expect(400);
    await write('put', '/page/accueil', 'NATIONAL_ADMIN', {
      title: 'a',
      body: '',
      slug: 'autre',
    }).expect(400);
    await write('put', '/page/accueil', 'NATIONAL_ADMIN', {
      title: 'a',
      body: `<p>${'x'.repeat(20_001)}</p>`,
    }).expect(400);
    expect(prisma.contentPage.upsert).not.toHaveBeenCalled();
  });

  it('refuses writes from anyone but a national admin, and from a visitor', async () => {
    for (const role of ['REGIONAL_ADMIN', 'NONE'])
      await write('put', '/page/accueil', role, {
        title: 'a',
        body: '',
      }).expect(403);
    await write('delete', '/page/accueil', 'REGIONAL_ADMIN').expect(403);
    await http()
      .put('/page/accueil')
      .set('Origin', 'http://localhost')
      .send({ title: 'a', body: '' })
      .expect(403);
    expect(prisma.contentPage.upsert).not.toHaveBeenCalled();
    expect(prisma.contentPage.delete).not.toHaveBeenCalled();
  });

  it('maps a delete of a missing page to 404 and a save race to 409', async () => {
    const error = (code: string) =>
      new Prisma.PrismaClientKnownRequestError('x', {
        code,
        clientVersion: 'test',
      });
    prisma.contentPage.delete.mockRejectedValue(error('P2025'));
    await write('delete', '/page/inconnue', 'NATIONAL_ADMIN').expect(404);
    prisma.contentPage.upsert.mockRejectedValue(error('P2002'));
    const res = await write('put', '/page/accueil', 'NATIONAL_ADMIN', {
      title: 'a',
      body: '',
    }).expect(409);
    expect((res.body as { code: string }).code).toBe('PAGE_CONFLICT');
  });
});
