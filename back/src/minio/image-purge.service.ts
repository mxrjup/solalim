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
 * A run removes at most this many objects, however many are orphans: a wrong database or an old backup
 * can make real images look orphan, and a small loss each day leaves time to see the error in the logs.
 * A real backlog is cleared over several days.
 */
export const MAX_PER_RUN = 5;
/** `PLACEHOLDER_KEY` of `seed/seed.ts` (the seed is not imported here: it loads the MinIO client). */
const SEED_IMAGE_KEY = 'seed-placeholder.png';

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

  private async isCited(key: string): Promise<boolean> {
    const [network, product, profile] = await Promise.all([
      this.prisma.network.count({ where: { imageKey: key } }),
      this.prisma.product.count({ where: { imageKey: key } }),
      this.prisma.producerProfile.count({ where: { imageKey: key } }),
    ]);
    return network + product + profile > 0;
  }

  /**
   * One run. Returns the number of objects removed. A storage or database failure is written in the
   * logs and never stops the back; a removal that fails is tried again the next day.
   */
  async purge(now = new Date()): Promise<number> {
    try {
      // The database is read first: an object uploaded after this read is younger than 24 h.
      const cited = await this.cited();
      const objects = await this.minio.list();
      const orphans = objects.filter(
        (object) =>
          !cited.has(object.key) &&
          now.getTime() - object.lastModified.getTime() >= MIN_AGE_MS,
      );
      if (!orphans.length) return 0;
      // The database must match the bucket: a wrong DATABASE_URL, a reset or a fresh seed cites keys the
      // bucket does not hold (or cites nothing). If under half of the cited keys exist there, nothing is removed.
      // The seed cites its own image and uploads it itself: it proves nothing about the database.
      const real = [...cited].filter((key) => key !== SEED_IMAGE_KEY);
      const keys = new Set(objects.map((object) => object.key));
      const present = real.filter((key) => keys.has(key)).length;
      if (!real.length || present * 2 < real.length) {
        this.logger.error(
          `Only ${present} of the ${real.length} cited images exist in the bucket: purge refused, check the database and the bucket`,
        );
        return 0;
      }
      const old = orphans.slice(0, MAX_PER_RUN);
      if (orphans.length > old.length)
        this.logger.warn(
          `${orphans.length} orphan images: removing ${old.length} only, the rest on the next runs. If this is not expected, check the database and the bucket`,
        );
      let removed = 0;
      for (const object of old) {
        try {
          // Read again just before the removal: a product copied meanwhile can cite the key now.
          if (await this.isCited(object.key)) continue;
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
      if (!(await this.isCited(key))) await this.minio.remove(key);
    } catch (error) {
      this.logger.error(`Cannot remove the image ${key}`, error);
    }
  }
}
