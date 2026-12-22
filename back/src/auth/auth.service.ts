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
    await this.prisma.$transaction([
      this.prisma.session.deleteMany({ where: { expiresAt: { lte: now } } }),
      // The session of a cookie sent before the login ends here.
      this.prisma.session.deleteMany({
        where: { id: previousToken ? sha256(previousToken) : '' },
      }),
      this.prisma.session.create({
        data: {
          id: sha256(token),
          userId: user.id,
          expiresAt: new Date(now.getTime() + IDLE_MS),
        },
      }),
      this.prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: now },
      }),
    ]);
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
    const target = await this.prisma.user.findUnique({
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
    const token = randomBytes(32).toString('base64url');
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.session.deleteMany({ where: { id: sessionId } }),
      this.prisma.session.create({
        data: {
          id: sha256(token),
          userId: target.id,
          impersonatorId: admin.id,
          expiresAt: new Date(now.getTime() + IMPERSONATION_MS),
        },
      }),
    ]);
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
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash,
          mustChangePassword: false,
          temporaryPasswordExpiresAt: null,
        },
      }),
      // Also the support sessions this account opened: they would otherwise outlive the password.
      this.prisma.session.deleteMany({
        where: {
          OR: [{ userId: user.id }, { impersonatorId: user.id }],
          id: { not: sessionId },
        },
      }),
    ]);
    await this.journal.write('PASSWORD_CHANGED', { authorId: user.id });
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
