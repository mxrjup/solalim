import { ForbiddenException, Injectable } from '@nestjs/common';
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
   * 403 unless the account may do `action` on the network. `network` is left out on creation.
   * National admin: everything. Regional admin: networks whose commune is in their regions.
   * Referent: edit only, on their own networks.
   */
  async assertNetwork(
    user: AuthUser,
    action: NetworkAction,
    network?: { id: number; communeId: number | null },
  ): Promise<void> {
    if (user.globalRole === 'NATIONAL_ADMIN') return;
    // shortcut: a regional admin cannot create yet, the request has no commune. T22 (#113) checks the commune of the request.
    if (
      network?.communeId != null &&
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
      network &&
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
}
