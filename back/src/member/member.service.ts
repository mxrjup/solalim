import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { toRoles } from '../auth/auth.mapping';
import type { AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { coded } from '../common/coded-error';
import { PrismaService } from '../prisma/prisma.service';
import type { MemberDto, MemberRequestDto } from './dto/member.dto';

const FLAGS = [
  'isBuyer',
  'isCandidate',
  'isProducer',
  'isReferent',
  'isRegulator',
] as const;

const userSelect = {
  select: {
    id: true,
    firstName: true,
    lastName: true,
    email: true,
    phone: true,
    active: true,
    globalRole: true,
  },
} as const;

type Row = Prisma.NetworkMembershipGetPayload<{
  include: { user: typeof userSelect };
}>;

const toDto = (m: Row): MemberDto => ({
  userId: m.user.id,
  firstName: m.user.firstName,
  lastName: m.user.lastName,
  email: m.user.email,
  phone: m.user.phone,
  active: m.user.active,
  roles: toRoles(m),
  subgroupId: m.subgroupId,
  validFrom: m.validFrom.toISOString(),
});

const concurrent = () =>
  coded(
    409,
    'The membership changed meanwhile, try again',
    'Conflict',
    'CONCURRENT_CHANGE',
  );

/** Maps the database errors of a membership write: a concurrent change 409, something deleted meanwhile 404. */
export function membershipWriteError(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    // Two requests at once opened the same membership: the partial unique index refused the second.
    if (error.code === 'P2002') return concurrent();
    // The network, the account or the sub-group was deleted between the check and the write.
    if (error.code === 'P2003' || error.code === 'P2025')
      return new NotFoundException('Network, account or sub-group not found');
  }
  return error;
}

/**
 * Members of a network and their roles (P08, inventory G13 and A4). Managers: referent of the
 * network, regional admin of its region, national admin. A change closes the current membership
 * and opens another (history, ADR 0005 section 6).
 */
@Injectable()
export class MemberService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionService,
  ) {}

  /** The people with a current membership. 404 for a network the caller cannot see, 403 for a non-manager. */
  async list(caller: AuthUser, networkId: number): Promise<MemberDto[]> {
    await this.managed(caller, networkId);
    const rows = await this.prisma.networkMembership.findMany({
      where: { networkId, validUntil: null },
      include: { user: userSelect },
      orderBy: [
        { user: { lastName: 'asc' } },
        { user: { firstName: 'asc' } },
        { id: 'asc' },
      ],
    });
    return rows.map(toDto);
  }

  /** Sets the roles of one account in the network. No change: nothing is written. All roles off: the membership ends. */
  async update(
    caller: AuthUser,
    networkId: number,
    userId: number,
    dto: MemberRequestDto,
  ): Promise<MemberDto> {
    await this.managed(caller, networkId);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const person = await tx.user.findUnique({
          where: { id: userId },
          ...userSelect,
        });
        if (!person) throw new NotFoundException('Account not found');
        const current = await tx.networkMembership.findFirst({
          where: { networkId, userId, validUntil: null },
        });
        if (caller.globalRole !== 'NATIONAL_ADMIN') {
          // Nobody gives themselves the buyer or candidate role: it would skip the answer of a manager
          // and open the automatic validation (P04) to accomplices.
          if (
            userId === caller.id &&
            ((dto.isBuyer ?? current?.isBuyer ?? false) !==
              (current?.isBuyer ?? false) ||
              (dto.isCandidate ?? current?.isCandidate ?? false) !==
                (current?.isCandidate ?? false))
          )
            throw coded(
              403,
              'You cannot change your own buyer or candidate role',
              'Forbidden',
              'SELF_ACTION',
            );
          // Only the national admin adds an account that is not yet a member (the others join by
          // candidacy, P04) and touches an admin or a stopped account: the answer holds personal data.
          if (!current) throw new NotFoundException('Account not found');
          if (person.globalRole !== 'NONE' || !person.active)
            throw new ForbiddenException({
              statusCode: 403,
              error: 'Forbidden',
              message: 'Forbidden',
              code: 'FORBIDDEN',
            });
        }
        await this.setRoles(tx, caller.id, networkId, userId, dto, current);
        const after = await tx.networkMembership.findFirst({
          where: { networkId, userId, validUntil: null },
          include: { user: userSelect },
        });
        return after
          ? toDto(after)
          : {
              userId: person.id,
              firstName: person.firstName,
              lastName: person.lastName,
              email: person.email,
              phone: person.phone,
              active: person.active,
              roles: [],
              subgroupId: null,
              validFrom: null,
            };
      });
    } catch (error) {
      throw membershipWriteError(error);
    }
  }

  /**
   * Writes the new roles of `userId` in the network, in the caller's transaction. No change: nothing
   * is written. All roles off: the membership ends. Shared with the candidacy routes (P04).
   * Checks no right: the caller (`update`, or the candidacy service for the account's own row) must have done it.
   */
  async setRoles(
    tx: Prisma.TransactionClient,
    authorId: number,
    networkId: number,
    userId: number,
    dto: MemberRequestDto,
    current: Prisma.NetworkMembershipGetPayload<object> | null,
  ): Promise<void> {
    const next = {
      isBuyer: dto.isBuyer ?? current?.isBuyer ?? false,
      isCandidate: dto.isCandidate ?? current?.isCandidate ?? false,
      isProducer: dto.isProducer ?? current?.isProducer ?? false,
      isReferent: dto.isReferent ?? current?.isReferent ?? false,
      isRegulator: dto.isRegulator ?? current?.isRegulator ?? false,
      subgroupId:
        dto.subgroupId === undefined
          ? (current?.subgroupId ?? null)
          : dto.subgroupId,
    };
    const any = FLAGS.some((f) => next[f]);
    // Nobody keeps a sub-group without a role: the answer stays the same as an absent row.
    if (!any) next.subgroupId = null;
    if (next.isRegulator && next.subgroupId === null)
      throw new BadRequestException('subgroupId is required for a regulator');
    if (
      next.subgroupId !== null &&
      !(await tx.networkSubgroup.count({
        where: { id: next.subgroupId, networkId },
      }))
    )
      throw new BadRequestException(
        'subgroupId must be a subgroup of this network',
      );

    const changed = FLAGS.filter((f) => next[f] !== (current?.[f] ?? false));
    const moved = next.subgroupId !== (current?.subgroupId ?? null);
    if (changed.length || moved) {
      const now = new Date();
      if (current) {
        // Only if still current: a request that closed it meanwhile must not be overwritten.
        const { count } = await tx.networkMembership.updateMany({
          where: { id: current.id, validUntil: null },
          data: { validUntil: now },
        });
        if (count !== 1) throw concurrent();
      }
      if (any)
        await tx.networkMembership.create({
          data: { userId, networkId, ...next, validFrom: now },
        });
      // Role names only: the person is `targetId`, never in `details` (ADR 0005, section 8).
      await tx.journalEntry.create({
        data: {
          action: 'MEMBERSHIP_UPDATED',
          authorId,
          targetType: 'User',
          targetId: userId,
          details: {
            networkId,
            changed: [...changed, ...(moved ? ['subgroupId'] : [])],
          },
        },
      });
    }
  }

  /** 404 for a network the caller cannot see, 403 unless they manage it. */
  private async managed(caller: AuthUser, id: number) {
    const network = await this.prisma.network.findFirst({
      where: { AND: [{ id }, this.permissions.networkScope(caller)] },
      select: { id: true, communeId: true },
    });
    if (!network) throw new NotFoundException('Network not found');
    await this.permissions.assertNetwork(caller, 'edit', network);
    return network;
  }
}
