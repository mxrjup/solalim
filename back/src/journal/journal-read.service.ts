import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { PermissionService } from '../auth/permission.service';
import { PrismaService } from '../prisma/prisma.service';
import type { JournalEntryDto } from './dto/journal-entry.dto';

/** Like the current app (inventory A7): the 1024 latest actions, the screen groups them by day. */
export const JOURNAL_LIMIT = 1024;

@Injectable()
export class JournalReadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionService,
  ) {}

  /** National admin only: the log names every account. */
  async latest(caller: AuthUser): Promise<JournalEntryDto[]> {
    this.permissions.assertNational(caller);
    const rows = await this.prisma.journalEntry.findMany({
      take: JOURNAL_LIMIT,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        author: { select: { id: true, firstName: true, lastName: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      action: r.action,
      author: r.author,
      targetType: r.targetType,
      targetId: r.targetId,
      details: r.details,
    }));
  }
}
