import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { coded } from '../common/coded-error';
import { JournalService } from '../journal/journal.service';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { SESSION_MAX_AGE_S } from './cookie';
import type { RegisterDto } from './dto/register.dto';
import { toMembershipDto, toRegionDto } from './auth.mapping';
import { AuthMeDto, AuthUser } from './auth.types';
import {
  dummyHash,
  hashPassword,
  normalizeEmail,
  verifyPassword,
} from './password';

const IDLE_MS = 8 * 60 * 60 * 1000;
/** A reset link lives one hour; a new one cannot be asked for within five minutes (V6, ADR 0009). */
const RESET_LINK_MS = 60 * 60 * 1000;
const RESET_RETRY_MS = 5 * 60 * 1000;
const MAX_MS = SESSION_MAX_AGE_S * 1000;
/** A support session ends after one hour, whatever the activity (ADR 0005, section 9). */
const IMPERSONATION_MS = 60 * 60 * 1000;
/** The last-seen date is written at most once a minute. */
const SLIDE_EVERY_MS = 60 * 1000;
/** Refused logins written to the journal, per account and per day. */
const MAX_FAILED_PER_DAY = 100;

const forbidden = () =>
  new ForbiddenException({
    statusCode: 403,
    error: 'Forbidden',
    message: 'Forbidden',
    code: 'FORBIDDEN',
  });

const sha256 = (text: string) =>
  createHash('sha256').update(text).digest('hex');

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly journal: JournalService,
    private readonly mail: MailService,
  ) {}

  /** Checks the password, opens a new session and returns its token (never stored: only its hash is). */
  async login(email: string, password: string, previousToken?: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    // Unknown and disabled accounts cost the same time as a real check.
    const good = await this.check(password, user?.passwordHash);
    if (!user || !user.active || !good) {
      await this.journalFailure(user?.id);
      throw new UnauthorizedException('Invalid credentials');
    }
    const now = new Date();
    if (
      user.mustChangePassword &&
      (user.temporaryPasswordExpiresAt ?? now) <= now
    ) {
      await this.journalFailure(user.id);
      throw coded(
        401,
        'Temporary password expired',
        'Unauthorized',
        'TEMP_PASSWORD_EXPIRED',
      );
    }
    const token = randomBytes(32).toString('base64url');
    const opened = await this.prisma.$transaction(async (tx) => {
      // First, so that the row is locked: the password, the address or the account may have changed
      // during the (slow) check, and that change has already closed the sessions (#444).
      const { count } = await tx.user.updateMany({
        where: {
          id: user.id,
          active: true,
          email,
          passwordHash: user.passwordHash,
        },
        data: { lastLoginAt: now },
      });
      if (!count) return false;
      await tx.session.deleteMany({ where: { expiresAt: { lte: now } } });
      // The session of a cookie sent before the login ends here.
      await tx.session.deleteMany({
        where: { id: previousToken ? sha256(previousToken) : '' },
      });
      await tx.session.create({
        data: {
          id: sha256(token),
          userId: user.id,
          expiresAt: new Date(now.getTime() + IDLE_MS),
        },
      });
      return true;
    });
    if (!opened) {
      await this.journalFailure(user.id);
      throw new UnauthorizedException('Invalid credentials');
    }
    await this.journal.write('LOGIN_OK', { authorId: user.id });
    return { token, me: await this.me(user) };
  }

  /** V4: creates a plain account (no role) and opens its session, like a login. */
  async register(dto: RegisterDto, previousToken?: string) {
    if (normalizeEmail(dto.password) === dto.email)
      throw new BadRequestException([
        'password must be different from the email',
      ]);
    const passwordHash = await hashPassword(dto.password);
    const token = randomBytes(32).toString('base64url');
    const now = new Date();
    let user;
    try {
      user = await this.prisma.user.create({
        data: {
          email: dto.email,
          firstName: dto.firstName,
          lastName: dto.lastName,
          phone: dto.phone ?? null,
          passwordHash,
          lastLoginAt: now,
          sessions: {
            create: {
              id: sha256(token),
              expiresAt: new Date(now.getTime() + IDLE_MS),
            },
          },
        },
      });
    } catch (error) {
      // An address already used, by an active or a disabled account: same answer.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw coded(
          409,
          'A user with this email already exists',
          'Conflict',
          'EMAIL_TAKEN',
        );
      throw error;
    }
    await this.prisma.session.deleteMany({
      where: { id: previousToken ? sha256(previousToken) : '' },
    });
    await this.journal.write('USER_REGISTERED', {
      authorId: user.id,
      targetType: 'User',
      targetId: user.id,
    });
    return { token, me: await this.me(user) };
  }

  /**
   * Support (ADR 0005, section 9): a national admin opens a read-only session as another account.
   * The admin's own session ends here; `stopImpersonation` gives a new one back. Journaled.
   */
  async impersonate(admin: AuthUser, sessionId: string, targetId: number) {
    if (admin.globalRole !== 'NATIONAL_ADMIN' || admin.impersonatedBy) {
      throw forbidden();
    }
    if (targetId === admin.id) {
      throw coded(409, 'Cannot act as yourself', 'Conflict', 'SELF_ACTION');
    }
    const token = randomBytes(32).toString('base64url');
    const now = new Date();
    const target = await this.prisma.$transaction(async (tx) => {
      await this.lockUsers(tx, admin.id, targetId);
      const target = await tx.user.findUnique({
        where: { id: targetId },
      });
      if (!target) throw new NotFoundException('Account not found');
      // Another national admin: no support needed, and no way to widen one's own view.
      if (target.globalRole === 'NATIONAL_ADMIN') throw forbidden();
      if (!target.active) {
        throw coded(
          409,
          'The account is disabled',
          'Conflict',
          'ACCOUNT_DISABLED',
        );
      }
      if (target.mustChangePassword) {
        throw coded(
          409,
          'The account must change its password first',
          'Conflict',
          'PASSWORD_CHANGE_PENDING',
        );
      }
      // The admin's session ended meanwhile (password reset, logout): no support session, which
      // `stopImpersonation` would turn into an admin session without a password (#444).
      const { count } = await tx.session.deleteMany({
        where: { id: sessionId },
      });
      if (!count) throw new UnauthorizedException();
      await tx.session.create({
        data: {
          id: sha256(token),
          userId: target.id,
          impersonatorId: admin.id,
          expiresAt: new Date(now.getTime() + IMPERSONATION_MS),
        },
      });
      return target;
    });
    await this.journal.write('IMPERSONATION_STARTED', {
      authorId: admin.id,
      targetType: 'User',
      targetId: target.id,
    });
    return {
      token,
      me: await this.me({
        ...this.toAuthUser(target),
        impersonatedBy: {
          id: admin.id,
          firstName: admin.firstName,
          lastName: admin.lastName,
        },
      }),
    };
  }

  /** Ends a support session and gives the admin a normal session back, without a password. */
  async stopImpersonation(user: AuthUser, sessionId: string) {
    const admin = user.impersonatedBy;
    if (!admin)
      throw coded(409, 'No support session', 'Conflict', 'NOT_IMPERSONATING');
    const row = await this.prisma.user.findUniqueOrThrow({
      where: { id: admin.id },
    });
    const token = randomBytes(32).toString('base64url');
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await this.lockUsers(tx, admin.id);
      // Two `stop` at once: only the one that really ends the session gets an admin session.
      const { count } = await tx.session.deleteMany({
        where: { id: sessionId },
      });
      if (!count)
        throw coded(409, 'No support session', 'Conflict', 'NOT_IMPERSONATING');
      await tx.session.create({
        data: {
          id: sha256(token),
          userId: row.id,
          expiresAt: new Date(now.getTime() + IDLE_MS),
        },
      });
    });
    await this.journal.write('IMPERSONATION_ENDED', {
      authorId: row.id,
      targetType: 'User',
      targetId: user.id,
    });
    return { token, me: await this.me(this.toAuthUser(row)) };
  }

  /**
   * Waits for a change of these accounts in progress (password, stop, address), and makes a later one wait: each of
   * them writes the account, then closes its sessions. Without it, a session created meanwhile stays open (#444).
   */
  private async lockUsers(tx: Prisma.TransactionClient, ...ids: number[]) {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR SHARE`;
  }

  async logout(token: string | undefined): Promise<void> {
    if (!token) return;
    const id = sha256(token);
    const session = await this.prisma.session.findUnique({ where: { id } });
    if (!session) return;
    await this.prisma.session.deleteMany({ where: { id } });
    // Leaving a support session is the end of the support, written under the admin's name.
    if (session.impersonatorId) {
      await this.journal.write('IMPERSONATION_ENDED', {
        authorId: session.impersonatorId,
        targetType: 'User',
        targetId: session.userId,
      });
      return;
    }
    await this.journal.write('LOGOUT', { authorId: session.userId });
  }

  /** The account of a cookie token, or null (no session, expired, disabled, temporary password out of date). */
  async authenticate(
    token: string,
  ): Promise<{ user: AuthUser; sessionId: string } | null> {
    const id = sha256(token);
    const session = await this.prisma.session.findUnique({
      where: { id },
      include: { user: true, impersonator: true },
    });
    if (!session) return null;
    const { user, impersonator } = session;
    const now = Date.now();
    const lastDay =
      session.createdAt.getTime() + (impersonator ? IMPERSONATION_MS : MAX_MS);
    const tempOut =
      user.mustChangePassword &&
      (user.temporaryPasswordExpiresAt?.getTime() ?? 0) <= now;
    if (
      session.expiresAt.getTime() <= now ||
      lastDay <= now ||
      !user.active ||
      tempOut ||
      // The admin behind a support session must still be an active national admin.
      (impersonator &&
        (!impersonator.active || impersonator.globalRole !== 'NATIONAL_ADMIN'))
    ) {
      return null;
    }
    if (now - session.lastSeenAt.getTime() > SLIDE_EVERY_MS) {
      await this.prisma.session.updateMany({
        where: { id },
        data: {
          lastSeenAt: new Date(now),
          expiresAt: new Date(Math.min(now + IDLE_MS, lastDay)),
        },
      });
    }
    return {
      sessionId: id,
      user: {
        ...this.toAuthUser(user),
        impersonatedBy: impersonator
          ? {
              id: impersonator.id,
              firstName: impersonator.firstName,
              lastName: impersonator.lastName,
            }
          : null,
      },
    };
  }

  private toAuthUser(user: {
    id: number;
    email: string;
    firstName: string;
    lastName: string;
    globalRole: AuthUser['globalRole'];
    mustChangePassword: boolean;
  }): AuthUser {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      globalRole: user.globalRole,
      mustChangePassword: user.mustChangePassword,
    };
  }

  async me(user: AuthUser): Promise<AuthMeDto> {
    const [admins, memberships] = await Promise.all([
      user.globalRole === 'REGIONAL_ADMIN'
        ? this.prisma.regionAdmin.findMany({
            where: { userId: user.id },
            include: { region: true },
            orderBy: { regionId: 'asc' },
          })
        : [],
      this.prisma.networkMembership.findMany({
        where: { userId: user.id, validUntil: null },
        include: { network: { select: { name: true } } },
        orderBy: { networkId: 'asc' },
      }),
    ]);
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      globalRole: user.globalRole,
      mustChangePassword: user.mustChangePassword,
      impersonatedBy: user.impersonatedBy ?? null,
      regions: admins.map(({ region }) => toRegionDto(region)),
      memberships: memberships.map(toMembershipDto),
    };
  }

  /** Sets a new password and closes every other session of the account. */
  async changePassword(
    user: AuthUser,
    sessionId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const row = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    if (!(await verifyPassword(currentPassword, row.passwordHash))) {
      throw new BadRequestException(['currentPassword is incorrect']);
    }
    if (normalizeEmail(newPassword) === row.email) {
      throw new BadRequestException([
        'newPassword must be different from the email',
      ]);
    }
    if (newPassword === currentPassword) {
      throw new BadRequestException([
        'newPassword must be different from the current password',
      ]);
    }
    const passwordHash = await hashPassword(newPassword);
    await this.prisma.$transaction(async (tx) => {
      // The password checked above must still be the stored one: an admin's reset made meanwhile must not be overwritten.
      const { count } = await tx.user.updateMany({
        where: { id: user.id, passwordHash: row.passwordHash },
        data: {
          passwordHash,
          mustChangePassword: false,
          temporaryPasswordExpiresAt: null,
        },
      });
      if (!count) {
        throw coded(
          409,
          'The account changed meanwhile, try again',
          'Conflict',
          'CONCURRENT_CHANGE',
        );
      }
      // Also the support sessions this account opened: they would otherwise outlive the password.
      await tx.session.deleteMany({
        where: {
          OR: [{ userId: user.id }, { impersonatorId: user.id }],
          id: { not: sessionId },
        },
      });
    });
    await this.journal.write('PASSWORD_CHANGED', { authorId: user.id });
  }

  /**
   * V6. Sends a reset link to an active account. The answer is the same for an unknown address (nothing to learn), and
   * the e-mail is not awaited. At most one link every five minutes per account: nobody can flood an inbox.
   */
  async forgotPassword(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, active: true, email: true },
    });
    if (!user?.active) return;
    const now = new Date();
    const recent = await this.prisma.passwordResetToken.count({
      where: {
        userId: user.id,
        createdAt: { gte: new Date(now.getTime() - RESET_RETRY_MS) },
      },
    });
    if (recent) return;
    const token = randomBytes(32).toString('base64url');
    const created = await this.prisma.$transaction(async (tx) => {
      // The older links of the account and every expired link end here. Before the lock, like in `resetPassword`:
      // the same order in both, or they could block each other.
      await tx.passwordResetToken.deleteMany({
        where: { OR: [{ userId: user.id }, { expiresAt: { lte: now } }] },
      });
      // The address changed, or the account was stopped, since the read above: no link for the old address (#460).
      await this.lockUsers(tx, user.id);
      const same = await tx.user.findUnique({
        where: { id: user.id, email, active: true },
        select: { id: true },
      });
      if (!same) return false;
      await tx.passwordResetToken.create({
        data: {
          id: sha256(token),
          userId: user.id,
          // The clock of the app, like `updatedAt` of the account (see resetPassword).
          createdAt: now,
          expiresAt: new Date(now.getTime() + RESET_LINK_MS),
        },
      });
      return true;
    });
    if (!created) return;
    void this.mail.send({
      to: user.email,
      subject: 'Nouveau mot de passe',
      text: [
        // No first name: the address of an account is not verified, and a first name typed by a stranger must not reach it.
        'Bonjour,',
        '',
        'Vous avez demandé un nouveau mot de passe. Ouvrez ce lien pour le choisir (il marche une fois, pendant une heure) :',
        '',
        this.mail.link(`/password/reset#token=${token}`),
        '',
        "Si vous n'avez rien demandé, ne faites rien : votre mot de passe ne change pas.",
      ].join('\n'),
    });
  }

  /** V6. Sets the new password with the link, ends every session of the account and uses the link up. */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    const id = sha256(token);
    const invalid = () =>
      coded(
        400,
        'This link is not valid or has expired',
        'Bad Request',
        'RESET_LINK_INVALID',
      );
    const link = await this.prisma.passwordResetToken.findUnique({
      where: { id },
      select: {
        createdAt: true,
        expiresAt: true,
        user: {
          select: { id: true, active: true, email: true, updatedAt: true },
        },
      },
    });
    // Checked before the hash: a wrong link must not cost a scrypt. An account changed after the link was sent (new
    // password, new address, stopped, even a login) no longer accepts it: `updatedAt` moves with each of these.
    if (
      !link ||
      link.expiresAt <= new Date() ||
      !link.user.active ||
      link.user.updatedAt > link.createdAt
    )
      throw invalid();
    if (normalizeEmail(newPassword) === link.user.email)
      throw new BadRequestException([
        'newPassword must be different from the email',
      ]);
    const passwordHash = await hashPassword(newPassword);
    const userId = link.user.id;
    await this.prisma.$transaction(async (tx) => {
      // Two tries with the same link: only one deletes it, the other stops here.
      const used = await tx.passwordResetToken.deleteMany({
        where: { id, expiresAt: { gt: new Date() } },
      });
      if (!used.count) throw invalid();
      await tx.passwordResetToken.deleteMany({ where: { userId } });
      // The account is read again in the write: stopped, or changed by an admin during the (slow) hash, the link loses.
      const { count } = await tx.user.updateMany({
        where: { id: userId, active: true, updatedAt: link.user.updatedAt },
        data: {
          passwordHash,
          mustChangePassword: false,
          temporaryPasswordExpiresAt: null,
        },
      });
      if (!count) throw invalid();
      await tx.session.deleteMany({
        where: { OR: [{ userId }, { impersonatorId: userId }] },
      });
    });
    await this.journal.write('PASSWORD_RESET_BY_LINK', { authorId: userId });
  }

  private async check(
    password: string,
    stored: string | undefined,
  ): Promise<boolean> {
    const good = await verifyPassword(password, stored ?? (await dummyHash()));
    return good && !!stored;
  }

  /** Only accounts that exist are written, at most 100 a day each: an unknown address (or a typo that is a password) never is. */
  private async journalFailure(userId: number | undefined): Promise<void> {
    if (userId === undefined) return;
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const failed = await this.prisma.journalEntry.count({
      where: {
        action: 'LOGIN_FAILED',
        targetId: userId,
        createdAt: { gte: since },
      },
    });
    if (failed < MAX_FAILED_PER_DAY) {
      await this.journal.write('LOGIN_FAILED', {
        targetType: 'User',
        targetId: userId,
      });
    }
  }
}
