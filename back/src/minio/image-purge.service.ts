import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MinioService } from './minio.service';

const DAY_MS = 24 * 60 * 60 * 1000;
/** A recent object is never removed: an upload can be in progress, its key not yet written in the database. */
export const MIN_AGE_MS = DAY_MS;
/** The first run waits, so that a restart loop does not list the bucket each time. */
const FIRST_RUN_MS = 10 * 60 * 1000;

/**
 * Removes the images that no network, product or producer profile cites (ADR 0008, section 11).
 * Runs in the process of the back, like the freeze of the orders: one instance only.
 */
@Injectable()
export class ImagePurgeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ImagePurgeService.name);
  private first?: NodeJS.Timeout;
  private daily?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly minio: MinioService,
  ) {}

  onModuleInit(): void {
    this.first = setTimeout(() => void this.purge(), FIRST_RUN_MS);
    this.daily = setInterval(() => void this.purge(), DAY_MS);
    // The timers must not keep the process alive on shutdown.
    this.first.unref();
    this.daily.unref();
  }

  onModuleDestroy(): void {
    clearTimeout(this.first);
    clearInterval(this.daily);
  }

  /** Keys cited by the database. */
  private async cited(): Promise<Set<string>> {
    const [networks, products, profiles] = await Promise.all([
      this.prisma.network.findMany({ select: { imageKey: true } }),
      this.prisma.product.findMany({
        where: { imageKey: { not: null } },
        select: { imageKey: true },
      }),
      this.prisma.producerProfile.findMany({
        where: { imageKey: { not: null } },
        select: { imageKey: true },
      }),
    ]);
    return new Set(
      [...networks, ...products, ...profiles].flatMap((row) =>
        row.imageKey ? [row.imageKey] : [],
      ),
    );
  }

  /**
   * One run. Returns the number of objects removed. A storage or database failure is written in the
   * logs and never stops the back; a removal that fails is tried again the next day.
   */
  async purge(now = new Date()): Promise<number> {
    try {
      // The database is read first: an object uploaded after this read is younger than 24 h.
      const cited = await this.cited();
      const old = (await this.minio.list()).filter(
        (object) =>
          !cited.has(object.key) &&
          now.getTime() - object.lastModified.getTime() >= MIN_AGE_MS,
      );
      let removed = 0;
      for (const object of old) {
        try {
          await this.minio.remove(object.key);
          removed += 1;
        } catch (error) {
          this.logger.error(`Cannot remove the image ${object.key}`, error);
        }
      }
      if (removed) this.logger.log(`Removed ${removed} orphan image(s)`);
      return removed;
    } catch (error) {
      this.logger.error('The purge of the orphan images failed', error);
      return 0;
    }
  }

  /**
   * After the erasure of an account: removes the image of its producer profile at once, if nothing
   * else cites it (a copied product can share the key). Never throws: the erasure is done.
   */
  async removeIfOrphan(key: string | null | undefined): Promise<void> {
    if (!key) return;
    try {
      const [network, product, profile] = await Promise.all([
        this.prisma.network.count({ where: { imageKey: key } }),
        this.prisma.product.count({ where: { imageKey: key } }),
        this.prisma.producerProfile.count({ where: { imageKey: key } }),
      ]);
      if (network + product + profile === 0) await this.minio.remove(key);
    } catch (error) {
      this.logger.error(`Cannot remove the image ${key}`, error);
    }
  }
}
