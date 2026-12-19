import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const RETENTION_MONTHS = 12;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Writes the action log (ADR 0005, section 8). Never put a name, an address or a person's id in `details`.
 * Keeps 12 months: a purge runs at start, then once a day (one back instance, ADR 0005).
 */
@Injectable()
export class JournalService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JournalService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  async write(
    action: string,
    entry: { authorId?: number; targetType?: string; targetId?: number } = {},
  ): Promise<void> {
    await this.prisma.journalEntry.create({ data: { action, ...entry } });
  }

  onModuleInit(): void {
    void this.purge();
    this.timer = setInterval(() => void this.purge(), DAY_MS);
    // The daily timer must not keep the process alive on shutdown.
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  /** Deletes the entries older than 12 months. A failure is logged and never stops the back. */
  async purge(now = new Date()): Promise<void> {
    const limit = new Date(now);
    limit.setUTCMonth(limit.getUTCMonth() - RETENTION_MONTHS);
    try {
      const { count } = await this.prisma.journalEntry.deleteMany({
        where: { createdAt: { lt: limit } },
      });
      if (count)
        this.logger.log(
          `${count} journal entries older than ${RETENTION_MONTHS} months removed`,
        );
    } catch (error) {
      this.logger.error('Journal purge failed', error as Error);
    }
  }
}
