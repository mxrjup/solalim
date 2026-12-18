import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** Writes the action log (ADR 0005, section 8). Never put a name, an address or a person's id in `details`. */
@Injectable()
export class JournalService {
  constructor(private readonly prisma: PrismaService) {}

  async write(
    action: string,
    entry: { authorId?: number; targetType?: string; targetId?: number } = {},
  ): Promise<void> {
    await this.prisma.journalEntry.create({ data: { action, ...entry } });
  }
}
