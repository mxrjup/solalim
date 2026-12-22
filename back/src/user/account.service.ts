import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { coded } from '../common/coded-error';
import { PrismaService } from '../prisma/prisma.service';
import type { AccountDto, UpdateAccountDto } from './dto/account.dto';

const select = {
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
} as const;

/** The caller's own account (inventory C11, C13). Every write targets `caller.id` only. */
@Injectable()
export class AccountService {
  constructor(private readonly prisma: PrismaService) {}

  get(caller: AuthUser): Promise<AccountDto> {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: caller.id },
      select,
    });
  }

  update(caller: AuthUser, dto: UpdateAccountDto): Promise<AccountDto> {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.user.findUniqueOrThrow({
        where: { id: caller.id },
        select,
      });
      const after = await tx.user.update({
        where: { id: caller.id },
        data: {
          firstName: dto.firstName,
          lastName: dto.lastName,
          phone: dto.phone,
        },
        select,
      });
      // Only the names of the fields that changed, never their values (ADR 0005, section 8).
      const changed = (['firstName', 'lastName', 'phone'] as const).filter(
        (k) => before[k] !== after[k],
      );
      if (changed.length)
        await tx.journalEntry.create({
          data: {
            action: 'USER_UPDATED',
            authorId: caller.id,
            targetType: 'User',
            targetId: caller.id,
            details: { changed },
          },
        });
      return after;
    });
  }

  /** C13: ends every membership, stops the account and its sessions. Refused for an admin. */
  async leave(caller: AuthUser): Promise<void> {
    const refused = () =>
      coded(
        403,
        'An admin account cannot leave this way',
        'Forbidden',
        'ADMIN_ACCOUNT',
      );
    if (caller.globalRole !== 'NONE') throw refused();
    await this.prisma.$transaction(async (tx) => {
      // The role is read again in the write: a promotion made meanwhile wins.
      const { count } = await tx.user.updateMany({
        where: { id: caller.id, active: true, globalRole: 'NONE' },
        data: { active: false, deactivatedById: caller.id },
      });
      if (count !== 1) throw refused();
      const now = new Date();
      // Also a membership with an end date still to come: it ends now.
      await tx.networkMembership.updateMany({
        where: {
          userId: caller.id,
          OR: [{ validUntil: null }, { validUntil: { gt: now } }],
        },
        data: { validUntil: now },
      });
      await tx.session.deleteMany({
        where: { OR: [{ userId: caller.id }, { impersonatorId: caller.id }] },
      });
      await tx.journalEntry.create({
        data: {
          action: 'USER_DEACTIVATED',
          authorId: caller.id,
          targetType: 'User',
          targetId: caller.id,
        },
      });
    });
  }
}
