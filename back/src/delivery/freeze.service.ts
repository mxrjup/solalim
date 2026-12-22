import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const DAY_MS = 24 * 60 * 60 * 1000;
/** The nightly freeze runs at 00:10, Paris time (ADR 0008, section 4). */
const RUN_AT_MS = 10 * 60 * 1000;

/** Today in Paris, as a date without time (the `freezeDate` column is a date). */
const parisToday = (now: Date) =>
  new Date(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(now),
  );

/**
 * Milliseconds until the next 00:10 in Paris.
 * shortcut: on the two days of the year when the clock changes, the run can be one hour off;
 * it is planned again after each run and the freeze is idempotent, so a late run only freezes later.
 */
export function msUntilNextRun(now = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value);
  const sinceMidnight =
    ((part('hour') * 60 + part('minute')) * 60 + part('second')) * 1000;
  const wait = RUN_AT_MS - sinceMidnight;
  return wait > 0 ? wait : wait + DAY_MS;
}

/**
 * Freezes the open orders whose freeze date is before today (P25, inventory T1, ADR 0008).
 * Its own task, with its own test: the legacy app had two tasks under one name and one never ran.
 * One back instance (ADR 0005): no lock. It runs at start to catch up, then every night.
 */
@Injectable()
export class FreezeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FreezeService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    void this.freezeDue();
    this.schedule();
  }

  onModuleDestroy(): void {
    clearTimeout(this.timer);
  }

  private schedule(): void {
    this.timer = setTimeout(() => {
      void this.freezeDue().finally(() => this.schedule());
    }, msUntilNextRun());
    // The timer must not keep the process alive on shutdown.
    this.timer.unref();
  }

  /** Returns how many orders were frozen. A failure is logged and never stops the back. */
  async freezeDue(now = new Date()): Promise<number> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const where = {
          state: 'OPEN' as const,
          freezeDate: { lt: parisToday(now) },
        };
        const due = await tx.delivery.findMany({
          where,
          select: { id: true },
        });
        let frozen = 0;
        for (const { id } of due) {
          // The same filter again: a manager who froze it, or moved its date, meanwhile keeps it.
          const { count } = await tx.delivery.updateMany({
            where: { id, ...where },
            data: { state: 'FROZEN' },
          });
          if (!count) continue;
          frozen += count;
          await tx.journalEntry.create({
            data: {
              action: 'DELIVERY_STATE_CHANGED',
              targetType: 'Delivery',
              targetId: id,
              details: { from: 'OPEN', to: 'FROZEN', auto: true },
            },
          });
        }
        if (frozen) this.logger.log(`${frozen} orders frozen`);
        return frozen;
      });
    } catch (error) {
      this.logger.error('Nightly freeze failed', error as Error);
      return 0;
    }
  }
}
