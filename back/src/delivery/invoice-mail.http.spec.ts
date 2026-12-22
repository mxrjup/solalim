import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { setupApp } from '../app.setup';
import type { AuthRequest } from '../auth/auth.types';
import { WriteRightsGuard } from '../auth/write-rights.guard';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { DeliveryService } from './delivery.service';
import { InvoiceMailController } from './invoice-mail.controller';
import { InvoiceMailService } from './invoice-mail.service';
import { PurchaseService } from './purchase.service';

const buyer = (
  userId: number,
  name: string,
  lines: object[],
  cents: number,
) => ({
  userId,
  firstName: name,
  lastName: `${name}\nDupont`,
  subgroupId: null,
  weightKg: '0.000',
  amountCents: cents,
  lines,
});
const summary = {
  products: [
    {
      productId: 1,
      name: 'Pommes',
      unit: 'kg',
      priceCents: 300,
      quantity: '4.000',
    },
    {
      productId: 2,
      name: 'Œufs',
      unit: 'boîte',
      priceCents: 250,
      quantity: '1.000',
    },
  ],
  buyers: [
    buyer(
      11,
      'Tom',
      [
        { productId: 1, quantity: '1.500', amountCents: 450 },
        { productId: 2, quantity: '1.000', amountCents: 250 },
      ],
      700,
    ),
    buyer(
      12,
      'Lou',
      [{ productId: 1, quantity: '2.500', amountCents: 750 }],
      750,
    ),
    buyer(13, 'Zoé', [], 0),
  ],
  totals: { weightKg: '0.000', amountCents: 1450 },
};

describe('Invoice e-mail routes (G16, HTTP, real guards)', () => {
  let app: INestApplication<App>;
  let parity = true;
  let manager = true;
  let state = 'FROZEN';
  const prisma = {
    user: { findMany: jest.fn() },
    journalEntry: { create: jest.fn(), count: jest.fn() },
    $executeRaw: jest.fn(),
    $transaction: jest.fn(),
  };
  const deliveries = { visible: jest.fn() };
  const purchases = { summaryExport: jest.fn() };
  const mail = { send: jest.fn(), enabled: true };
  const flush = () => new Promise((resolve) => setImmediate(resolve));

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [InvoiceMailController],
      providers: [
        InvoiceMailService,
        { provide: PrismaService, useValue: prisma },
        { provide: DeliveryService, useValue: deliveries },
        { provide: PurchaseService, useValue: purchases },
        { provide: MailService, useValue: mail },
        { provide: ConfigService, useValue: { get: () => parity } },
        {
          provide: APP_GUARD,
          useValue: {
            canActivate: (context: {
              switchToHttp: () => { getRequest: () => AuthRequest };
            }) => {
              context.switchToHttp().getRequest().user = {
                id: 7,
                globalRole: 'NONE',
                firstName: 'Marc',
                lastName: 'Référent',
              } as AuthRequest['user'];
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
    manager = true;
    state = 'FROZEN';
    deliveries.visible.mockImplementation(() =>
      Promise.resolve({ row: { id: 5, state }, ctx: { manager } }),
    );
    purchases.summaryExport.mockResolvedValue({
      name: 'Janvier\n2027',
      summary,
      partial: false,
    });
    prisma.journalEntry.count.mockResolvedValue(0);
    // Only the asked accounts, and only the active ones (13 is stopped).
    const accounts = [
      { id: 11, email: 'tom@example.org', active: true },
      { id: 12, email: 'lou@example.org', active: true },
      { id: 14, email: 'old@example.org', active: false },
    ];
    prisma.user.findMany.mockImplementation(
      ({ where }: { where: { id: { in: number[] }; active: boolean } }) =>
        Promise.resolve(
          accounts
            .filter(
              (a) => where.id.in.includes(a.id) && a.active === where.active,
            )
            .map(({ id, email }) => ({ id, email })),
        ),
    );
    mail.send.mockResolvedValue(true);
    mail.enabled = true;
    prisma.$executeRaw.mockResolvedValue(1);
    prisma.$transaction.mockImplementation(
      (fn: (tx: typeof prisma) => unknown) => fn(prisma),
    );
  });

  const send = (body: object) =>
    request(app.getHttpServer()).post('/delivery/5/invoice-mail').send(body);
  const ok = {
    subject: 'Bilan {{commande}}',
    body: 'Bonjour {{prenom}} {{nom}} :\n{{achats}}\nTotal {{total}} {{inconnu}} {{constructor}}',
  };

  it('shows the default text and the buyers with a purchase', async () => {
    const res = await request(app.getHttpServer())
      .get('/delivery/5/invoice-mail')
      .expect(200);
    expect(res.body).toMatchObject({
      subject: expect.stringContaining('{{commande}}') as string,
      body: expect.stringContaining('{{achats}}') as string,
      recipients: [
        { userId: 11, firstName: 'Tom', amountCents: 700 },
        { userId: 12, firstName: 'Lou', amountCents: 750 },
      ],
    });
  });

  it('writes to each buyer with a purchase, with their own lines, a signature, and names on one line', async () => {
    const res = await send(ok).expect(202);
    expect(res.body).toEqual({ recipients: 2 });
    await flush();
    expect(mail.send).toHaveBeenCalledTimes(2);
    expect(mail.send).toHaveBeenNthCalledWith(1, {
      to: 'tom@example.org',
      subject: 'Bilan Janvier 2027',
      text: 'Bonjour Tom Tom Dupont :\n- Pommes : 1,5 kg (4,50 €)\n- Œufs : 1 boîte (2,50 €)\nTotal 7,00 € {{inconnu}} {{constructor}}\n\n--\nTexte écrit par Marc Référent, gestionnaire du réseau, et envoyé par Solalim.',
    });
    // Each buyer gets their own lines only.
    expect(mail.send).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        to: 'lou@example.org',
        text: expect.stringContaining(
          'Bonjour Lou Lou Dupont :\n- Pommes : 2,5 kg (7,50 €)\nTotal 7,50 €',
        ) as string,
      }),
    );
    expect(prisma.journalEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'INVOICE_MAIL_QUEUED',
        authorId: 7,
        targetId: 5,
        details: { recipients: 2 },
      }) as object,
    });
  });

  it('writes only to the chosen buyers, and refuses someone who is not a buyer of this delivery', async () => {
    await send({ ...ok, userIds: [12] }).expect(202);
    await flush();
    expect(mail.send).toHaveBeenCalledTimes(1);
    expect(mail.send).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'lou@example.org' }),
    );
    mail.send.mockClear();
    await send({ ...ok, userIds: [12, 13] }).expect(400); // 13 bought nothing
    await send({ ...ok, userIds: [99] }).expect(400);
    expect(mail.send).not.toHaveBeenCalled();
  });

  it('keeps the subject on one line even with a field of several lines', async () => {
    await send({ subject: 'Bilan {{achats}}', body: 'x' }).expect(202);
    await flush();
    expect(mail.send).toHaveBeenCalledWith(
      expect.objectContaining({
        subject: 'Bilan - Pommes : 1,5 kg (4,50 €) - Œufs : 1 boîte (2,50 €)',
      }),
    );
  });

  it('allows one send an hour for a delivery (429), and refuses a stopped account as only recipient', async () => {
    prisma.journalEntry.count.mockResolvedValue(1);
    const res = await send(ok).expect(429);
    expect(res.body).toMatchObject({ code: 'TOO_SOON' });
    expect(mail.send).not.toHaveBeenCalled();
    prisma.journalEntry.count.mockResolvedValue(0);
    purchases.summaryExport.mockResolvedValue({
      name: 'x',
      summary: {
        ...summary,
        buyers: [
          buyer(
            14,
            'Old',
            [{ productId: 1, quantity: '1.000', amountCents: 300 }],
            300,
          ),
        ],
      },
      partial: false,
    });
    await send(ok).expect(400);
  });

  it('takes the lock before it counts, and refuses with no mail server (503) or a text too long for a buyer (400)', async () => {
    await send(ok).expect(202);
    await flush();
    expect(prisma.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
      prisma.journalEntry.count.mock.invocationCallOrder[0],
    );
    prisma.journalEntry.create.mockClear();
    mail.send.mockClear();
    mail.enabled = false;
    const off = await send(ok).expect(503);
    expect(off.body).toMatchObject({ code: 'MAIL_DISABLED' });
    mail.enabled = true;
    const long = await send({
      subject: 'a',
      body: '{{achats}}'.repeat(500),
    }).expect(400);
    expect(long.body).toMatchObject({ code: 'TEXT_TOO_LONG' });
    expect(prisma.journalEntry.create).not.toHaveBeenCalled();
    expect(mail.send).not.toHaveBeenCalled();
  });

  it('counts a buyer once when the list repeats them, and refuses an empty list', async () => {
    await send({ ...ok, userIds: [12, 12] }).expect(202);
    await flush();
    expect(mail.send).toHaveBeenCalledTimes(1);
    await send({ ...ok, userIds: [] }).expect(400);
  });

  it('refuses a delivery that is not frozen (409), a non-manager (403), a bad body (400) and the flag off (404)', async () => {
    for (state of ['PREPARATION', 'OPEN', 'ADMINS', 'TERMINATED']) {
      const res = await send(ok).expect(409);
      expect(res.body).toMatchObject({ code: 'WRONG_STATE' });
    }
    // The preview works in any state: the manager reads the text before the freeze.
    await request(app.getHttpServer())
      .get('/delivery/5/invoice-mail')
      .expect(200);
    state = 'FROZEN';
    manager = false;
    await send(ok).expect(403);
    await request(app.getHttpServer())
      .get('/delivery/5/invoice-mail')
      .expect(403);
    manager = true;
    await send({ subject: 'a\nb', body: 'x' }).expect(400);
    await send({ subject: '', body: 'x' }).expect(400);
    await send({ subject: 'a', body: 'x', userIds: ['a'] }).expect(400);
    await send({ subject: 'a', body: 'x', extra: 1 }).expect(400);
    parity = false;
    await send(ok).expect(404);
    await request(app.getHttpServer())
      .get('/delivery/5/invoice-mail')
      .expect(404);
    expect(mail.send).not.toHaveBeenCalled();
  });

  it('answers 202 even if the e-mails cannot leave', async () => {
    mail.send.mockResolvedValue(false);
    await send(ok).expect(202);
    await flush();
    expect(mail.send).toHaveBeenCalledTimes(2);
  });
});
