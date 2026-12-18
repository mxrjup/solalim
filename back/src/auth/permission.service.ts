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
    if (user.globalRole === 'NATIONAL_ADMIN') return;
    if (
      network.communeId != null &&
      user.globalRole === 'REGIONAL_ADMIN' &&
      (await this.prisma.commune.count({
        where: {
          id: network.communeId,
          region: { admins: { some: { userId: user.id } } },
        },
      })) > 0
    )
      return;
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

  /**
   * The networks the account may see. Everyone: visible and active networks. Also, hidden or
   * inactive ones: all for a national admin, those of their regions for a regional admin, their
   * own for a referent.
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
          some: { userId: user.id, isReferent: true, validUntil: null },
        },
      });
    return { OR: scope };
  }
}
