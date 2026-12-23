import { ForbiddenException, Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from './auth.types';

export type NetworkAction = 'create' | 'edit' | 'delete';

const forbidden = () =>
  new ForbiddenException({
    statusCode: 403,
    error: 'Forbidden',
    message: 'Forbidden',
    code: 'FORBIDDEN',
  });

/** The one place where rights are decided (ADR 0005, section 7). */
@Injectable()
export class PermissionService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 403 unless the account may do `action` on the network. On creation `network` has no id:
   * only its commune. National admin: everything. Regional admin: networks whose commune is in
   * their regions. Referent: edit only, on their own networks.
   */
  async assertNetwork(
    user: AuthUser,
    action: NetworkAction,
    network: { id?: number; communeId: number | null },
  ): Promise<void> {
    if (await this.isNetworkAdmin(user, network.communeId)) return;
    if (
      action === 'edit' &&
      network.id !== undefined &&
      (await this.prisma.networkMembership.count({
        where: {
          userId: user.id,
          networkId: network.id,
          isReferent: true,
          validUntil: null,
        },
      })) > 0
    )
      return;
    throw forbidden();
  }

  /** True for a national admin, or a regional admin of the region of the commune (not for a referent). */
  async isNetworkAdmin(
    user: AuthUser,
    communeId: number | null,
  ): Promise<boolean> {
    if (user.globalRole === 'NATIONAL_ADMIN') return true;
    return (
      communeId != null &&
      user.globalRole === 'REGIONAL_ADMIN' &&
      (await this.prisma.commune.count({
        where: {
          id: communeId,
          region: { admins: { some: { userId: user.id } } },
        },
      })) > 0
    );
  }

  /**
   * The networks the account may see. Everyone: visible and active networks. Also, hidden or
   * inactive ones: all for a national admin, those of their regions for a regional admin, their
   * own for a referent or a producer (a producer linked to a hidden network manages its orders, #325).
   */
  networkScope(user?: AuthUser): Prisma.NetworkWhereInput {
    if (user?.globalRole === 'NATIONAL_ADMIN') return {};
    const scope: Prisma.NetworkWhereInput[] = [{ visible: true, active: true }];
    if (user?.globalRole === 'REGIONAL_ADMIN')
      scope.push({
        commune: { region: { admins: { some: { userId: user.id } } } },
      });
    if (user)
      scope.push({
        memberships: {
          some: {
            userId: user.id,
            validUntil: null,
            OR: [{ isReferent: true }, { isProducer: true }],
          },
        },
      });
    return { OR: scope };
  }

  /** 403 unless the account manages accounts: a national or a regional admin. */
  assertManagesUsers(user: AuthUser): void {
    if (user.globalRole === 'NONE') throw forbidden();
  }

  /** 403 unless national admin. */
  assertNational(user: AuthUser): void {
    if (user.globalRole !== 'NATIONAL_ADMIN') throw forbidden();
  }

  /** The networks the account manages: all for a national admin, those of their regions for a regional admin. */
  managedNetworks(user: AuthUser): Prisma.NetworkWhereInput {
    return user.globalRole === 'NATIONAL_ADMIN'
      ? {}
      : { commune: { region: { admins: { some: { userId: user.id } } } } };
  }

  /** `scope=manage` of the network list: what the account manages (all, its regions, referent of) and, from P10, where it is a producer. */
  manageScope(user: AuthUser): Prisma.NetworkWhereInput {
    if (user.globalRole === 'NATIONAL_ADMIN') return {};
    const mine = (role: Prisma.NetworkMembershipWhereInput) => ({
      memberships: { some: { userId: user.id, validUntil: null, ...role } },
    });
    const scope: Prisma.NetworkWhereInput[] = [
      mine({ isReferent: true }),
      mine({ isProducer: true }),
    ];
    if (user.globalRole === 'REGIONAL_ADMIN')
      scope.push(this.managedNetworks(user));
    return { OR: scope };
  }

  /**
   * The accounts the account manages (ADR 0005, section 7). A national admin: all. A regional
   * admin: accounts without global role that have a referent membership, all of them in the
   * networks they manage. Anyone else: 403.
   */
  userScope(user: AuthUser): Prisma.UserWhereInput {
    this.assertManagesUsers(user);
    if (user.globalRole === 'NATIONAL_ADMIN') return {};
    const referent = { isReferent: true, validUntil: null };
    // Written as "outside the regions": a network without commune is outside, and a negated
    // relation filter would let it through (NULL in SQL).
    const outside = {
      OR: [
        { communeId: null },
        { commune: { region: { admins: { none: { userId: user.id } } } } },
      ],
    };
    return {
      globalRole: 'NONE',
      memberships: {
        some: referent,
        none: { ...referent, network: outside },
      },
    };
  }

  /** 403 unless every network is one the account manages. */
  async assertManagedNetworks(user: AuthUser, ids: number[]): Promise<void> {
    if (user.globalRole === 'NATIONAL_ADMIN' || !ids.length) return;
    if (
      (await this.prisma.network.count({
        where: { id: { in: ids }, ...this.managedNetworks(user) },
      })) !== ids.length
    )
      throw forbidden();
  }
}
