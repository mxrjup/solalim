import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { setupApp } from '../app.setup';
import type { AuthRequest, AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { WriteRightsGuard } from '../auth/write-rights.guard';
import { MailService } from '../mail/mail.service';
import { MemberService } from '../member/member.service';
import { PrismaService } from '../prisma/prisma.service';
import { CandidacyController } from './candidacy.controller';
import { CandidacyService } from './candidacy.service';

/** Real controller, services and guards; the account (id 7) comes from a header. */
describe('Candidacy routes (HTTP, real guards)', () => {
  let app: INestApplication<App>;
  let parity = true;
  const prisma = {
    network: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
    commune: { count: jest.fn() },
    user: { count: jest.fn(), findUnique: jest.fn() },
    networkSubgroup: { count: jest.fn() },
    networkMembership: {
      count: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    journalEntry: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  const mail = { send: jest.fn(), link: (p: string) => `https://app.test${p}` };
  // The e-mail is sent after the answer, without being awaited.
  const sent = () => new Promise((resolve) => setImmediate(resolve));
  const at = new Date('2027-01-01T00:00:00Z');
  const row = (roles: object = {}) => ({
    id: 40,
    userId: 7,
    networkId: 2,
    isBuyer: false,
    isCandidate: false,
    isProducer: false,
    isReferent: false,
    isRegulator: false,
    subgroupId: null,
    validFrom: at,
    validUntil: null,
    ...roles,
  });

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [CandidacyController],
      providers: [
        CandidacyService,
        MemberService,
        PermissionService,
        { provide: PrismaService, useValue: prisma },
        { provide: MailService, useValue: mail },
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
    prisma.network.findFirst.mockResolvedValue({
      id: 2,
      communeId: 9,
      autoValidate: false,
    });
    prisma.network.findUnique.mockResolvedValue({
      autoValidate: false,
      name: 'Lac et montagne',
    });
    prisma.commune.count.mockResolvedValue(0);
    prisma.user.count.mockResolvedValue(1);
    prisma.user.findUnique.mockResolvedValue({
      email: 'tom@example.org',
      firstName: 'Tom',
    });
    mail.send.mockResolvedValue(true);
    prisma.networkSubgroup.count.mockResolvedValue(1);
    prisma.networkMembership.count.mockResolvedValue(0);
    prisma.networkMembership.findFirst.mockResolvedValue(null);
    prisma.networkMembership.updateMany.mockResolvedValue({ count: 1 });
  });

  const call = (
    method: 'get' | 'post' | 'put' | 'delete',
    path: string,
    role: string,
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](path)
      .set('x-role', role)
      .set('Origin', 'http://localhost')
      .send(body);
  const opened = () =>
    (prisma.networkMembership.create.mock.calls as [{ data: object }][]).map(
      ([a]) => a.data,
    );
  const journaled = () =>
    (prisma.journalEntry.create.mock.calls as [{ data: object }][]).map(
      ([a]) => a.data,
    );

  it('is hidden like an unknown route while the parity flag is off', async () => {
    parity = false;
    await call('post', '/network/2/candidacy', 'NONE').expect(404);
    await call('get', '/candidacy', 'NONE').expect(404);
    await call('post', '/network/2/leave', 'NONE').expect(404);
    expect(prisma.networkMembership.create).not.toHaveBeenCalled();
  });

  describe('apply (C2)', () => {
    it('opens a candidacy, with a journal line without the person in the details', async () => {
      const res = await call('post', '/network/2/candidacy', 'NONE').expect(
        200,
      );
      expect(res.body).toEqual({ status: 'CANDIDATE' });
      expect(opened()).toEqual([
        expect.objectContaining({
          userId: 7,
          networkId: 2,
          isCandidate: true,
          isBuyer: false,
        }),
      ]);
      expect(journaled()).toEqual([
        expect.objectContaining({
          action: 'MEMBERSHIP_UPDATED',
          authorId: 7,
          targetId: 7,
          details: { networkId: 2, changed: ['isCandidate'] },
        }),
      ]);
    });

    it('makes a buyer at once when the network validates by itself and the account was accepted elsewhere, and says so by e-mail (C2)', async () => {
      prisma.network.findUnique.mockResolvedValue({
        autoValidate: true,
        name: 'Lac et montagne',
      });
      prisma.networkMembership.count.mockResolvedValue(1);
      const res = await call('post', '/network/2/candidacy', 'NONE').expect(
        200,
      );
      expect(res.body).toEqual({ status: 'MEMBER' });
      expect(opened()).toEqual([
        expect.objectContaining({ isBuyer: true, isCandidate: false }),
      ]);
      expect(prisma.networkMembership.count).toHaveBeenCalledWith({
        where: {
          userId: 7,
          isBuyer: true,
          validUntil: null,
          networkId: { not: 2 },
        },
      });
      await sent();
      expect(mail.send).toHaveBeenCalledTimes(1);
      expect(mail.send).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'tom@example.org',
          subject: 'Candidature acceptée',
        }),
      );
    });

    it('keeps a candidacy when the account was never accepted elsewhere', async () => {
      prisma.network.findUnique.mockResolvedValue({ autoValidate: true });
      const res = await call('post', '/network/2/candidacy', 'NONE').expect(
        200,
      );
      expect(res.body).toEqual({ status: 'CANDIDATE' });
      await sent();
      expect(mail.send).not.toHaveBeenCalled();
    });

    it('reads the automatic validation inside the transaction: switched off meanwhile, a candidate only', async () => {
      prisma.network.findFirst.mockResolvedValue({
        id: 2,
        communeId: 9,
        autoValidate: true,
      });
      prisma.networkMembership.count.mockResolvedValue(1);
      const res = await call('post', '/network/2/candidacy', 'NONE').expect(
        200,
      );
      expect(res.body).toEqual({ status: 'CANDIDATE' });
    });

    it('refuses a member (409) and ignores a second candidacy', async () => {
      prisma.networkMembership.findFirst.mockResolvedValue(
        row({ isBuyer: true }),
      );
      const res = await call('post', '/network/2/candidacy', 'NONE').expect(
        409,
      );
      expect(res.body).toMatchObject({ code: 'ALREADY_MEMBER' });
      prisma.networkMembership.findFirst.mockResolvedValue(
        row({ isCandidate: true }),
      );
      const again = await call('post', '/network/2/candidacy', 'NONE').expect(
        200,
      );
      expect(again.body).toEqual({ status: 'CANDIDATE' });
      expect(prisma.networkMembership.create).not.toHaveBeenCalled();
    });

    it('answers 404 for a network the account cannot see', async () => {
      prisma.network.findFirst.mockResolvedValue(null);
      await call('post', '/network/2/candidacy', 'NONE').expect(404);
    });

    it('can still withdraw from a network that became hidden', async () => {
      prisma.network.findFirst.mockResolvedValue(null);
      prisma.networkMembership.findFirst.mockResolvedValue(
        row({ isCandidate: true }),
      );
      await call('delete', '/network/2/candidacy', 'NONE').expect(204);
    });
  });

  describe('cancel (C3) and leave (C4)', () => {
    it('withdraws a pending candidacy and ends the membership', async () => {
      prisma.networkMembership.findFirst.mockResolvedValue(
        row({ isCandidate: true }),
      );
      await call('delete', '/network/2/candidacy', 'NONE').expect(204);
      expect(prisma.networkMembership.updateMany).toHaveBeenCalledTimes(1);
      expect(prisma.networkMembership.create).not.toHaveBeenCalled();
    });

    it('answers 404 when there is no pending candidacy, or nothing to leave', async () => {
      prisma.networkMembership.findFirst.mockResolvedValue(
        row({ isBuyer: true }),
      );
      await call('delete', '/network/2/candidacy', 'NONE').expect(404);
      prisma.networkMembership.findFirst.mockResolvedValue(
        row({ isReferent: true }),
      );
      await call('post', '/network/2/leave', 'NONE').expect(404);
      expect(prisma.networkMembership.updateMany).not.toHaveBeenCalled();
    });

    it('leaves as buyer and regulator but keeps the referent role', async () => {
      prisma.networkMembership.findFirst.mockResolvedValue(
        row({
          isBuyer: true,
          isReferent: true,
          isRegulator: true,
          subgroupId: 5,
        }),
      );
      await call('post', '/network/2/leave', 'NONE').expect(204);
      expect(opened()).toEqual([
        expect.objectContaining({
          isBuyer: false,
          isRegulator: false,
          isReferent: true,
        }),
      ]);
    });
  });

  describe('pending (G2)', () => {
    const pendingRow = {
      userId: 12,
      networkId: 2,
      validFrom: at,
      network: { name: 'Réseau' },
      user: {
        firstName: 'Léa',
        lastName: 'Martin',
        email: 'lea@example.org',
        phone: null,
      },
    };

    it('lists the pending candidacies of the networks the caller manages', async () => {
      prisma.networkMembership.findMany.mockResolvedValue([pendingRow]);
      const res = await call('get', '/candidacy', 'NONE').expect(200);
      expect(res.body).toEqual([
        {
          networkId: 2,
          networkName: 'Réseau',
          userId: 12,
          firstName: 'Léa',
          lastName: 'Martin',
          email: 'lea@example.org',
          phone: null,
          since: '2027-01-01T00:00:00.000Z',
        },
      ]);
      // A plain account sees only the networks where it is referent.
      expect(prisma.networkMembership.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            isCandidate: true,
            validUntil: null,
            network: {
              OR: [
                {
                  memberships: {
                    some: { userId: 7, isReferent: true, validUntil: null },
                  },
                },
              ],
            },
          }) as object,
        }),
      );
    });

    it('adds the networks of the regions of a regional admin', async () => {
      prisma.networkMembership.findMany.mockResolvedValue([]);
      await call('get', '/candidacy', 'REGIONAL_ADMIN').expect(200);
      const { where } = (
        prisma.networkMembership.findMany.mock.calls as [
          { where: { network: { OR: object[] } } },
        ][]
      )[0][0];
      expect(where.network.OR).toContainEqual({
        commune: { region: { admins: { some: { userId: 7 } } } },
      });
    });

    it('adds the whole scope of an admin', async () => {
      prisma.networkMembership.findMany.mockResolvedValue([]);
      await call('get', '/candidacy', 'NATIONAL_ADMIN').expect(200);
      const { where } = (
        prisma.networkMembership.findMany.mock.calls as [
          { where: { network: { OR: object[] } } },
        ][]
      )[0][0];
      expect(where.network.OR).toContainEqual({});
    });
  });

  describe('answer (G2)', () => {
    const answer = (role: string, accept: boolean) =>
      call('put', '/network/2/candidacy/12', role, { accept });

    it('accepts a candidate as buyer, refuses and ends the other', async () => {
      prisma.networkMembership.findFirst.mockResolvedValue(
        row({ userId: 12, isCandidate: true }),
      );
      await answer('NATIONAL_ADMIN', true).expect(204);
      expect(opened()).toEqual([
        expect.objectContaining({
          userId: 12,
          isBuyer: true,
          isCandidate: false,
        }),
      ]);
      prisma.networkMembership.create.mockClear();
      await answer('NATIONAL_ADMIN', false).expect(204);
      expect(prisma.networkMembership.create).not.toHaveBeenCalled();
    });

    it('tells the candidate the answer by e-mail (C15), on one line', async () => {
      prisma.network.findUnique.mockResolvedValue({
        autoValidate: false,
        // A line break typed in the name stays on one line of the e-mail.
        name: 'Lac\n  et montagne',
      });
      prisma.networkMembership.findFirst.mockResolvedValue(
        row({ userId: 12, isCandidate: true }),
      );
      await answer('NATIONAL_ADMIN', true).expect(204);
      await sent();
      expect(mail.send).toHaveBeenCalledWith({
        to: 'tom@example.org',
        subject: 'Candidature acceptée',
        text: 'Bonjour,\n\nVotre candidature au réseau « Lac et montagne » est acceptée. Vous pouvez maintenant commander.\n\nhttps://app.test/network/2',
      });
      mail.send.mockClear();
      await answer('NATIONAL_ADMIN', false).expect(204);
      await sent();
      expect(mail.send).toHaveBeenCalledWith(
        expect.objectContaining({
          subject: 'Candidature refusée',
          text: expect.stringContaining("n'a pas été retenue") as string,
        }),
      );
    });

    it('keeps the answer when the e-mail cannot be prepared, and sends none when there is no pending candidacy', async () => {
      prisma.networkMembership.findFirst.mockResolvedValue(
        row({ userId: 12, isCandidate: true }),
      );
      prisma.user.findUnique.mockRejectedValue(new Error('db down'));
      await answer('NATIONAL_ADMIN', true).expect(204);
      await sent();
      expect(opened()).toHaveLength(1);
      expect(mail.send).not.toHaveBeenCalled();
      prisma.networkMembership.findFirst.mockResolvedValue(null);
      await answer('NATIONAL_ADMIN', true).expect(404);
      await sent();
      expect(mail.send).not.toHaveBeenCalled();
    });

    it("refuses to answer one's own candidacy and a stopped account", async () => {
      const own = await call(
        'put',
        '/network/2/candidacy/7',
        'NATIONAL_ADMIN',
        {
          accept: true,
        },
      ).expect(403);
      expect(own.body).toMatchObject({ code: 'SELF_ACTION' });
      prisma.user.count.mockResolvedValue(0);
      await answer('NATIONAL_ADMIN', true).expect(404);
      expect(prisma.networkMembership.create).not.toHaveBeenCalled();
    });

    it('is for managers only', async () => {
      await answer('NONE', true).expect(403);
      await answer('REGIONAL_ADMIN', true).expect(403);
      expect(prisma.networkMembership.create).not.toHaveBeenCalled();
    });

    it('lets the referent of this network and the admin of its region answer, not others', async () => {
      prisma.networkMembership.findFirst.mockResolvedValue(
        row({ userId: 12, isCandidate: true }),
      );
      // Referent of another network, or admin of another region: the right check finds nothing.
      await answer('NONE', true).expect(403);
      await answer('REGIONAL_ADMIN', true).expect(403);
      expect(prisma.networkMembership.create).not.toHaveBeenCalled();
      prisma.networkMembership.count.mockResolvedValue(1);
      await answer('NONE', true).expect(204);
      prisma.networkMembership.count.mockResolvedValue(0);
      prisma.commune.count.mockResolvedValue(1);
      await answer('REGIONAL_ADMIN', true).expect(204);
      expect(prisma.commune.count).toHaveBeenCalledWith({
        where: {
          id: 9,
          region: { admins: { some: { userId: 7 } } },
        },
      });
    });

    it('answers 404 when the account has no pending candidacy, 400 for a bad body', async () => {
      await answer('NATIONAL_ADMIN', true).expect(404);
      await call('put', '/network/2/candidacy/12', 'NATIONAL_ADMIN', {
        accept: 'yes',
      }).expect(400);
    });
  });

  describe('validation (G3)', () => {
    const set = (role: string, body: object) =>
      call('put', '/network/2/validation', role, body);

    it('turns the automatic validation on, with one journal line, and none without change', async () => {
      prisma.network.updateMany.mockResolvedValue({ count: 1 });
      await set('NATIONAL_ADMIN', { autoValidate: true }).expect(204);
      expect(prisma.network.updateMany).toHaveBeenCalledWith({
        where: { id: 2, NOT: { autoValidate: true } },
        data: { autoValidate: true },
      });
      expect(journaled()).toEqual([
        expect.objectContaining({
          action: 'NETWORK_UPDATED',
          targetType: 'Network',
          targetId: 2,
        }),
      ]);
      prisma.journalEntry.create.mockClear();
      prisma.network.updateMany.mockResolvedValue({ count: 0 });
      await set('NATIONAL_ADMIN', { autoValidate: true }).expect(204);
      expect(prisma.journalEntry.create).not.toHaveBeenCalled();
    });

    it('lets the referent of this network and the admin of its region set it, not others', async () => {
      prisma.network.updateMany.mockResolvedValue({ count: 1 });
      await set('NONE', { autoValidate: true }).expect(403);
      await set('REGIONAL_ADMIN', { autoValidate: true }).expect(403);
      expect(prisma.network.updateMany).not.toHaveBeenCalled();
      prisma.networkMembership.count.mockResolvedValue(1);
      await set('NONE', { autoValidate: true }).expect(204);
      prisma.networkMembership.count.mockResolvedValue(0);
      prisma.commune.count.mockResolvedValue(1);
      await set('REGIONAL_ADMIN', { autoValidate: true }).expect(204);
      expect(prisma.network.updateMany).toHaveBeenCalledTimes(2);
    });

    it('is for managers only and needs a boolean', async () => {
      await set('NONE', { autoValidate: true }).expect(403);
      await set('NATIONAL_ADMIN', { autoValidate: 'on' }).expect(400);
      expect(prisma.network.updateMany).not.toHaveBeenCalled();
    });
  });
});
