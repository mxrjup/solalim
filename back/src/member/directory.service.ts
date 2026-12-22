import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { toRoles } from '../auth/auth.mapping';
import type { AuthUser, MembershipRole } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { PrismaService } from '../prisma/prisma.service';
import type {
  DirectoryDto,
  DirectoryEntryDto,
  DirectoryQueryDto,
} from './dto/directory.dto';

const user = {
  select: {
    id: true,
    firstName: true,
    lastName: true,
    email: true,
    phone: true,
    active: true,
  },
} as const;

type Row = Prisma.NetworkMembershipGetPayload<{
  include: { user: typeof user };
}>;

/** What an ordinary member may learn about another member. */
const SHOWN: MembershipRole[] = ['REFERENT', 'PRODUCER', 'REGULATOR'];

/**
 * `mine`: the viewer's own sub-group, for the member view. There a regulator shows only in the
 * viewer's sub-group, and no one's sub-group is given away unless it is the viewer's own.
 */
const toEntry = (
  m: Row,
  mine?: { subgroupId: number | null },
): DirectoryEntryDto => {
  const same =
    !mine || (mine.subgroupId !== null && m.subgroupId === mine.subgroupId);
  return {
    userId: m.user.id,
    firstName: m.user.firstName,
    lastName: m.user.lastName,
    email: m.user.email,
    phone: m.user.phone,
    active: m.user.active,
    roles: toRoles(m).filter(
      (r) => !mine || (SHOWN.includes(r) && (r !== 'REGULATOR' || same)),
    ),
    subgroupId: same ? m.subgroupId : null,
    lastPurchaseAt: null,
  };
};

/**
 * Directory of a network (P23, inventory C14 and G14). Managers (referent, regional admin of the
 * region, national admin) see every current member. An ordinary member sees the referents and the
 * producers of the network and the regulators of their own sub-group, active accounts only, and
 * only those roles. A candidate, or an account out of the network, gets 403.
 */
@Injectable()
export class DirectoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionService,
  ) {}

  async list(
    caller: AuthUser,
    networkId: number,
    query: DirectoryQueryDto,
  ): Promise<DirectoryDto> {
    const network = await this.prisma.network.findFirst({
      where: {
        AND: [{ id: networkId }, this.permissions.networkScope(caller)],
      },
      select: { id: true, communeId: true },
    });
    if (!network) throw new NotFoundException('Network not found');

    const manages = await this.permissions
      .assertNetwork(caller, 'edit', network)
      .then(() => true)
      .catch((e: unknown) => {
        if (e instanceof ForbiddenException) return false;
        throw e;
      });
    const order = [
      { user: { lastName: 'asc' } },
      { user: { firstName: 'asc' } },
      { id: 'asc' },
    ] as const;

    if (manages) {
      const rows = await this.prisma.networkMembership.findMany({
        where: {
          networkId,
          validUntil: null,
          ...(query.subgroupId !== undefined && {
            subgroupId: query.subgroupId,
          }),
        },
        include: { user },
        orderBy: [...order],
      });
      const last = await this.lastPurchases(
        networkId,
        rows.map((m) => m.user.id),
      );
      return {
        scope: 'FULL',
        entries: rows.map((m) => ({
          ...toEntry(m),
          lastPurchaseAt: last.get(m.user.id) ?? null,
        })),
      };
    }

    const mine = await this.prisma.networkMembership.findFirst({
      where: { networkId, userId: caller.id, validUntil: null },
    });
    // A candidate is not a member yet: no list of people.
    if (!mine || toRoles(mine).every((r) => r === 'CANDIDATE'))
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        message: 'Forbidden',
        code: 'FORBIDDEN',
      });
    const rows = await this.prisma.networkMembership.findMany({
      where: {
        networkId,
        validUntil: null,
        user: { active: true },
        OR: [
          { isReferent: true },
          { isProducer: true },
          ...(mine.subgroupId !== null
            ? [{ isRegulator: true, subgroupId: mine.subgroupId }]
            : []),
        ],
      },
      include: { user },
      orderBy: [...order],
    });
    return { scope: 'MEMBER', entries: rows.map((m) => toEntry(m, mine)) };
  }

  /** When each account last wrote a purchase in a delivery of the network (C14, G14: managers only). */
  private async lastPurchases(
    networkId: number,
    userIds: number[],
  ): Promise<Map<number, string>> {
    if (!userIds.length) return new Map();
    const rows = await this.prisma.$queryRaw<{ userId: number; last: Date }[]>`
      SELECT pu."userId", MAX(pu."updatedAt") AS last
      FROM "Purchase" pu
        JOIN "Product" p ON p.id = pu."productId"
        JOIN "Delivery" d ON d.id = p."deliveryId"
      WHERE d."networkId" = ${networkId} AND pu."userId" IN (${Prisma.join(userIds)})
      GROUP BY pu."userId"`;
    return new Map(rows.map((r) => [r.userId, r.last.toISOString()]));
  }
}
