import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { toMembershipDto, toRegionDto } from '../auth/auth.mapping';
import type { AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { hashPassword } from '../auth/password';
import {
  temporaryPassword,
  temporaryPasswordExpiry,
} from '../auth/temporary-password';
import { coded } from '../common/coded-error';
import { fold, PAGE_SIZE } from '../network/network.service';
import { ImagePurgeService } from '../minio/image-purge.service';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateUserDto } from './dto/create-user.dto';
import type { UpdateUserDto } from './dto/update-user.dto';
import type { CreatedUserDto, UserDto, UserPageDto } from './dto/user.dto';

/** What a UserDto needs. A regional admin sees only the memberships in the networks they manage. */
const include = (managed: Prisma.NetworkWhereInput) =>
  ({
    regions: { include: { region: true }, orderBy: { regionId: 'asc' } },
    memberships: {
      where: { validUntil: null, network: managed },
      include: { network: { select: { name: true } } },
      orderBy: { networkId: 'asc' },
    },
  }) satisfies Prisma.UserInclude;

type UserRow = Prisma.UserGetPayload<{ include: ReturnType<typeof include> }>;

const toUserDto = (u: UserRow): UserDto => ({
  id: u.id,
  email: u.email,
  firstName: u.firstName,
  lastName: u.lastName,
  phone: u.phone,
  globalRole: u.globalRole,
  mustChangePassword: u.mustChangePassword,
  regions: u.regions.map(({ region }) => toRegionDto(region)),
  memberships: u.memberships.map(toMembershipDto),
  active: u.active,
  createdAt: u.createdAt.toISOString(),
  lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
  temporaryPasswordExpiresAt:
    u.temporaryPasswordExpiresAt?.toISOString() ?? null,
});

@Injectable()
export class UserService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionService,
    private readonly images: ImagePurgeService,
  ) {}

  /** `q`: every word must appear in the first name, last name or e-mail. */
  async list(caller: AuthUser, page: number, q?: string): Promise<UserPageDto> {
    const where = this.permissions.userScope(caller);
    const words = fold(q ?? '')
      .split(/\s+/)
      .filter(Boolean);
    if (words.length) return this.search(caller, page, where, words);
    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        include: include(this.permissions.managedNetworks(caller)),
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        orderBy: { id: 'asc' },
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items: users.map(toUserDto), total, pageSize: PAGE_SIZE };
  }

  /** shortcut: reads the names of the whole perimeter and filters in memory (accents ignored without a database extension), a few thousand accounts at most; move to a stored search column beyond that. */
  private async search(
    caller: AuthUser,
    page: number,
    where: Prisma.UserWhereInput,
    words: string[],
  ): Promise<UserPageDto> {
    const names = await this.prisma.user.findMany({
      where,
      select: { id: true, firstName: true, lastName: true, email: true },
      orderBy: { id: 'asc' },
    });
    const ids = names
      .filter((u) => {
        const text = fold(`${u.firstName} ${u.lastName} ${u.email}`);
        return words.every((word) => text.includes(word));
      })
      .map((u) => u.id);
    const shown = ids.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const users = shown.length
      ? await this.prisma.user.findMany({
          where: { AND: [{ id: { in: shown } }, where] },
          include: include(this.permissions.managedNetworks(caller)),
          orderBy: { id: 'asc' },
        })
      : [];
    return {
      items: users.map(toUserDto),
      total: ids.length,
      pageSize: PAGE_SIZE,
    };
  }

  /** 404 for an unknown account and for one outside the perimeter: the answer does not tell which. */
  async get(caller: AuthUser, id: number): Promise<UserDto> {
    const user = await this.prisma.user.findFirst({
      where: { AND: [{ id }, this.permissions.userScope(caller)] },
      include: include(this.permissions.managedNetworks(caller)),
    });
    if (!user) throw new NotFoundException('User not found');
    return toUserDto(user);
  }

  async create(caller: AuthUser, dto: CreateUserDto): Promise<CreatedUserDto> {
    this.permissions.assertManagesUsers(caller);
    const globalRole = dto.globalRole ?? 'NONE';
    const regionIds = [...new Set(dto.regionIds ?? [])];
    const networkIds = [...new Set(dto.referentNetworkIds ?? [])];
    // A regional admin creates referents of their networks, nothing more.
    if (globalRole !== 'NONE' || regionIds.length)
      this.permissions.assertNational(caller);
    if (caller.globalRole !== 'NATIONAL_ADMIN' && !networkIds.length)
      throw new BadRequestException(['referentNetworkIds should not be empty']);
    await this.checkRegions(globalRole, regionIds, regionIds);
    await this.checkNetworks(caller, networkIds);

    const password = temporaryPassword();
    const passwordHash = await hashPassword(password);
    let user: UserRow;
    try {
      // The journal line is written with the account: no account without it, no lost password.
      user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email: dto.email,
            firstName: dto.firstName,
            lastName: dto.lastName,
            passwordHash,
            globalRole,
            mustChangePassword: true,
            temporaryPasswordExpiresAt: temporaryPasswordExpiry(),
            regions: { create: regionIds.map((regionId) => ({ regionId })) },
            memberships: {
              create: networkIds.map((networkId) => ({
                networkId,
                isReferent: true,
              })),
            },
          },
          include: include(this.permissions.managedNetworks(caller)),
        });
        await tx.journalEntry.create({
          data: {
            action: 'USER_CREATED',
            authorId: caller.id,
            targetType: 'User',
            targetId: created.id,
            // Counts, never the values: the journal keeps no personal data.
            details: {
              globalRole,
              regions: regionIds.length,
              referentNetworks: networkIds.length,
            },
          },
        });
        return created;
      }, TRANSACTION_OPTIONS);
    } catch (error) {
      // P2003: a network was deleted between the check and the write.
      throw (
        emailTaken(error) ??
        (prismaCode(error) === 'P2003'
          ? new BadRequestException([
              'referentNetworkIds must only contain existing networks',
            ])
          : error)
      );
    }
    return { user: toUserDto(user), temporaryPassword: password };
  }

  /**
   * Replaces the given fields. `globalRole` and `regionIds` are for a national admin, who cannot
   * change their own. `referentNetworkIds` replaces the referent networks inside the perimeter of
   * the caller only; the other memberships stay as they are.
   */
  async update(
    caller: AuthUser,
    id: number,
    dto: UpdateUserDto,
  ): Promise<UserDto> {
    const target = await this.prisma.user.findFirst({
      where: { AND: [{ id }, this.permissions.userScope(caller)] },
      include: { regions: true },
    });
    if (!target) throw new NotFoundException('User not found');
    const globalRole = dto.globalRole ?? target.globalRole;
    const current = target.regions.map((r) => r.regionId);
    const roleChanged = globalRole !== target.globalRole;
    const regionsChanged =
      dto.regionIds !== undefined && !sameSet(dto.regionIds, current);
    if (roleChanged || regionsChanged) {
      this.permissions.assertNational(caller);
      if (target.id === caller.id)
        throw coded(
          409,
          'You cannot change your own role or regions',
          'Conflict',
          'SELF_ACTION',
        );
    }
    const regionIds =
      globalRole === 'REGIONAL_ADMIN'
        ? [...new Set(dto.regionIds ?? current)]
        : [];
    // Only when they change: an old account with odd regions can still get a new first name.
    if (roleChanged || regionsChanged)
      await this.checkRegions(globalRole, dto.regionIds, regionIds);
    const networkIds = dto.referentNetworkIds && [
      ...new Set(dto.referentNetworkIds),
    ];
    if (networkIds) {
      if (caller.globalRole !== 'NATIONAL_ADMIN' && !networkIds.length)
        throw new BadRequestException([
          'referentNetworkIds should not be empty',
        ]);
      await this.checkNetworks(caller, networkIds);
    }

    const managed = this.permissions.managedNetworks(caller);
    return this.prisma
      .$transaction(async (tx) => {
        if (roleChanged && globalRole !== 'NATIONAL_ADMIN')
          await this.assertNotLastNational(tx, target);
        // The address is read again under a row lock (`NO KEY UPDATE`: an insert that points at the account, like a journal
        // line, does not wait for it): `target` was read before, and the address may have changed
        // meanwhile (even to come back to this one). The sessions end if the address really changes (#455).
        const [stored] =
          dto.email === undefined
            ? []
            : await tx.$queryRaw<{ email: string }[]>`
                SELECT email FROM "User" WHERE id = ${id} FOR NO KEY UPDATE`;
        const emailChanged =
          dto.email !== undefined &&
          dto.email !== (stored?.email ?? target.email);
        await tx.user
          .update({
            // Same role as read: the rights were checked on it. A promotion made meanwhile must not let a regional
            // admin change the address of the new admin (#460).
            where: { id, globalRole: target.globalRole },
            data: {
              email: dto.email,
              firstName: dto.firstName,
              lastName: dto.lastName,
              phone: dto.phone,
              // Written only when it changes: an older value never undoes a promotion made meanwhile.
              globalRole: roleChanged ? globalRole : undefined,
            },
          })
          // The only unique column written here is the address.
          .catch(async (error: unknown) => {
            // Not found, but the account is still there: its role changed.
            if (
              prismaCode(error) === 'P2025' &&
              (await tx.user.count({ where: { id } }))
            )
              assertWritten(0);
            throw emailTaken(error) ?? error;
          });
        if (roleChanged || regionsChanged) {
          await tx.regionAdmin.deleteMany({ where: { userId: id } });
          await tx.regionAdmin.createMany({
            data: regionIds.map((regionId) => ({ userId: id, regionId })),
          });
        }
        if (networkIds)
          // Two requests at once on the same network: the partial unique index of the memberships refuses the second.
          await this.setReferents(tx, id, managed, networkIds).catch(
            (error: unknown) => {
              throw error instanceof Prisma.PrismaClientKnownRequestError &&
                error.code === 'P2002'
                ? coded(
                    409,
                    'The memberships changed meanwhile, try again',
                    'Conflict',
                    'CONCURRENT_CHANGE',
                  )
                : error;
            },
          );
        // A new address ends the sessions: the old one may not be the owner's any more.
        if (emailChanged)
          await tx.session.deleteMany({
            where: { OR: [{ userId: id }, { impersonatorId: id }] },
          });
        // Only the names of the fields that changed, never their values. Nothing changed: no line.
        const changed = [
          emailChanged && 'email',
          dto.firstName !== undefined &&
            dto.firstName !== target.firstName &&
            'firstName',
          dto.lastName !== undefined &&
            dto.lastName !== target.lastName &&
            'lastName',
          dto.phone !== undefined && dto.phone !== target.phone && 'phone',
          roleChanged && 'globalRole',
          regionsChanged && 'regions',
          networkIds && 'referentNetworks',
        ].filter((k): k is string => typeof k === 'string');
        if (changed.length)
          await tx.journalEntry.create({
            data: {
              action: 'USER_UPDATED',
              authorId: caller.id,
              targetType: 'User',
              targetId: id,
              details: { changed },
            },
          });
        return toUserDto(
          await tx.user.findUniqueOrThrow({
            where: { id },
            include: include(managed),
          }),
        );
        // Up to 400 membership writes: more than the default 5 s.
      }, TRANSACTION_OPTIONS)
      .catch((error: unknown) => {
        // P2003: a region or a network was deleted between the check and the write.
        throw prismaCode(error) === 'P2003'
          ? new BadRequestException([
              'regionIds and referentNetworkIds must only contain existing items',
            ])
          : error;
      })
      .catch(notFoundIfGone);
  }

  /** Stops the account: no login, no session. Reversible; remembers who did it (a national admin's act is undone by a national admin only). */
  async deactivate(caller: AuthUser, id: number): Promise<UserDto> {
    const target = await this.managed(caller, id);
    if (target.id === caller.id)
      throw selfAction('You cannot deactivate yourself');
    // A national admin takes over an account stopped by someone else: only a national admin undoes it then.
    if (
      !target.active &&
      caller.globalRole === 'NATIONAL_ADMIN' &&
      target.deactivatedBy?.globalRole !== 'NATIONAL_ADMIN'
    )
      await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.user.updateMany({
          where: { id, active: false },
          data: { deactivatedById: caller.id },
        });
        assertWritten(count);
        await this.log(tx, 'USER_DEACTIVATED', caller, id);
      });
    if (target.active)
      await this.prisma.$transaction(async (tx) => {
        await this.assertNotLastNational(tx, target);
        // Only if still active: two calls at once must not overwrite a reactivation made meanwhile.
        // The role read above decided whether the last national admin needs a check: it must still hold.
        const { count } = await tx.user.updateMany({
          where: { id, active: true, globalRole: target.globalRole },
          data: { active: false, deactivatedById: caller.id },
        });
        assertWritten(count);
        await tx.session.deleteMany({
          where: { OR: [{ userId: id }, { impersonatorId: id }] },
        });
        await this.log(tx, 'USER_DEACTIVATED', caller, id);
      });
    return this.get(caller, id);
  }

  async activate(caller: AuthUser, id: number): Promise<UserDto> {
    const target = await this.managed(caller, id);
    // An account stopped by a national admin, or by an admin who is gone, waits for a national admin.
    if (
      !target.active &&
      (!target.deactivatedBy ||
        target.deactivatedBy.globalRole === 'NATIONAL_ADMIN')
    )
      this.permissions.assertNational(caller);
    if (!target.active)
      await this.prisma.$transaction(async (tx) => {
        // Only if nobody took the stop over meanwhile: the right to undo it was decided on what was read.
        const { count } = await tx.user.updateMany({
          where: { id, active: false, deactivatedById: target.deactivatedById },
          data: { active: true, deactivatedById: null },
        });
        assertWritten(count);
        await this.log(tx, 'USER_ACTIVATED', caller, id);
      });
    return this.get(caller, id);
  }

  /** A new temporary password, sent this once. Every session of the account ends. */
  async resetPassword(
    caller: AuthUser,
    id: number,
  ): Promise<{
    temporaryPassword: string;
    temporaryPasswordExpiresAt: string;
  }> {
    const target = await this.managed(caller, id);
    if (target.id === caller.id)
      throw selfAction('You cannot reset your own password here');
    // A regional admin must not learn the password of an account a national admin stopped.
    if (!target.active) this.permissions.assertNational(caller);
    const password = temporaryPassword();
    const passwordHash = await hashPassword(password);
    const expires = temporaryPasswordExpiry();
    await this.prisma.$transaction(async (tx) => {
      // Same state as read: a stop or a promotion made meanwhile must not hand a password to the caller.
      const { count } = await tx.user.updateMany({
        where: { id, active: target.active, globalRole: target.globalRole },
        data: {
          passwordHash,
          mustChangePassword: true,
          temporaryPasswordExpiresAt: expires,
        },
      });
      assertWritten(count);
      await tx.session.deleteMany({
        where: { OR: [{ userId: id }, { impersonatorId: id }] },
      });
      await this.log(tx, 'USER_PASSWORD_RESET', caller, id);
    });
    return {
      temporaryPassword: password,
      temporaryPasswordExpiresAt: expires.toISOString(),
    };
  }

  /**
   * Right to erasure (RGPD), national admin only. One transaction: the journal keeps only ids, so
   * the details of the entries about this account go, and `authorId` becomes null by itself (SetNull).
   */
  async remove(caller: AuthUser, id: number): Promise<void> {
    this.permissions.assertNational(caller);
    const target = await this.managed(caller, id);
    if (target.id === caller.id) throw selfAction('You cannot delete yourself');
    const profile = await this.prisma.producerProfile.findUnique({
      where: { userId: id },
      select: { imageKey: true },
    });
    await this.prisma
      .$transaction(async (tx) => {
        await this.assertNotLastNational(tx, target);
        await tx.journalEntry.updateMany({
          where: { targetType: 'User', targetId: id },
          data: { details: Prisma.DbNull },
        });
        await tx.user.delete({ where: { id } });
        await this.log(tx, 'USER_DELETED', caller, id);
      })
      .catch(notFoundIfGone);
    // The profile went with the account: its image goes too, if nothing else cites it (RGPD).
    await this.images.removeIfOrphan(profile?.imageKey);
  }

  /** The account in the perimeter of the caller, or 404. */
  private async managed(caller: AuthUser, id: number) {
    const user = await this.prisma.user.findFirst({
      where: { AND: [{ id }, this.permissions.userScope(caller)] },
      include: { deactivatedBy: { select: { globalRole: true } } },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  /** 409 when it would leave no active national admin (read in the same transaction as the write). */
  private async assertNotLastNational(
    tx: Prisma.TransactionClient,
    target: { id: number; globalRole: string; active: boolean },
  ): Promise<void> {
    if (target.globalRole !== 'NATIONAL_ADMIN' || !target.active) return;
    // One at a time: two national admins stopping each other would both see the other still active.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${NATIONAL_LOCK})`;
    const others = await tx.user.count({
      where: {
        globalRole: 'NATIONAL_ADMIN',
        active: true,
        id: { not: target.id },
      },
    });
    if (!others)
      throw coded(
        409,
        'The last national admin cannot be removed',
        'Conflict',
        'LAST_NATIONAL_ADMIN',
      );
  }

  private log(
    tx: Prisma.TransactionClient,
    action: string,
    caller: AuthUser,
    targetId: number,
  ) {
    return tx.journalEntry.create({
      data: { action, authorId: caller.id, targetType: 'User', targetId },
    });
  }

  /** Regions of a regional admin: 400 when they do not fit the role or do not exist. */
  private async checkRegions(
    globalRole: string,
    given: number[] | undefined,
    regionIds: number[],
  ): Promise<void> {
    if (globalRole === 'REGIONAL_ADMIN' && !regionIds.length)
      throw new BadRequestException([
        'regionIds should not be empty for a regional admin',
      ]);
    if (globalRole !== 'REGIONAL_ADMIN' && given?.length)
      throw new BadRequestException([
        'regionIds must be empty unless the role is regional admin',
      ]);
    if (
      regionIds.length &&
      (await this.prisma.region.count({ where: { id: { in: regionIds } } })) !==
        regionIds.length
    )
      throw new BadRequestException([
        'regionIds must only contain existing regions',
      ]);
  }

  /** Referent networks: 400 for a network that does not exist (a national admin only), 403 outside the perimeter. */
  private async checkNetworks(
    caller: AuthUser,
    networkIds: number[],
  ): Promise<void> {
    // A regional admin gets 403 for an unknown network as for one outside their regions.
    if (
      caller.globalRole === 'NATIONAL_ADMIN' &&
      networkIds.length &&
      (await this.prisma.network.count({
        where: { id: { in: networkIds } },
      })) !== networkIds.length
    )
      throw new BadRequestException([
        'referentNetworkIds must only contain existing networks',
      ]);
    await this.permissions.assertManagedNetworks(caller, networkIds);
  }

  /**
   * Makes the account referent of exactly `networkIds` among the networks of the perimeter.
   * A membership is history: the current row is closed and a new one opened (ADR 0005, section 6).
   */
  private async setReferents(
    tx: Prisma.TransactionClient,
    userId: number,
    managed: Prisma.NetworkWhereInput,
    networkIds: number[],
  ): Promise<void> {
    const rows = await tx.networkMembership.findMany({
      where: { userId, validUntil: null, network: managed },
    });
    const now = new Date();
    const change = async (
      networkId: number,
      row: (typeof rows)[number] | undefined,
      isReferent: boolean,
    ) => {
      const next = { ...row, isReferent };
      if (row)
        await tx.networkMembership.update({
          where: { id: row.id },
          data: { validUntil: now },
        });
      if (
        next.isBuyer ||
        next.isCandidate ||
        next.isProducer ||
        next.isReferent ||
        next.isRegulator
      )
        await tx.networkMembership.create({
          data: {
            userId,
            networkId,
            isBuyer: next.isBuyer ?? false,
            isCandidate: next.isCandidate ?? false,
            isProducer: next.isProducer ?? false,
            isReferent,
            isRegulator: next.isRegulator ?? false,
            // A regulator keeps their sub-group when a referent change reopens the row (ADR 0008, section 1).
            subgroupId: next.subgroupId ?? null,
            validFrom: now,
          },
        });
    };
    for (const networkId of networkIds) {
      const row = rows.find((r) => r.networkId === networkId);
      if (!row?.isReferent) await change(networkId, row, true);
    }
    for (const row of rows)
      if (row.isReferent && !networkIds.includes(row.networkId))
        await change(row.networkId, row, false);
  }
}

const prismaCode = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError
    ? error.code
    : undefined;

/** P2025: the account disappeared between the read and the write: 404, not 500. */
const notFoundIfGone = (error: unknown): never => {
  throw prismaCode(error) === 'P2025'
    ? new NotFoundException('User not found')
    : error;
};

/** The write is guarded by the state that was read: 0 rows means someone changed the account meanwhile. */
const assertWritten = (count: number): void => {
  if (count !== 1)
    throw coded(
      409,
      'The account changed meanwhile, try again',
      'Conflict',
      'CONCURRENT_CHANGE',
    );
};

const TRANSACTION_OPTIONS = { timeout: 30_000 };

const sameSet = (a: number[], b: number[]) =>
  new Set(a).size === new Set(b).size && a.every((x) => b.includes(x));

/** 409 EMAIL_TAKEN for a unique-constraint error, else undefined. */
const emailTaken = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002'
    ? coded(
        409,
        'A user with this email already exists',
        'Conflict',
        'EMAIL_TAKEN',
      )
    : undefined;

/** Key of the transaction lock that serialises changes to the national admins. */
const NATIONAL_LOCK = 1700001;

const selfAction = (message: string) =>
  coded(409, message, 'Conflict', 'SELF_ACTION');
