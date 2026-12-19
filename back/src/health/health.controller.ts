import {
  Controller,
  Get,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Public } from '../auth/public.decorator';
import { MinioService } from '../minio/minio.service';
import { PrismaService } from '../prisma/prisma.service';

type Check = 'ok' | 'error';

/** A hung database or storage must give a 503, not a hung probe. */
export const CHECK_TIMEOUT_MS = 3000;

/** Health check for Docker, the deploy script and monitoring. Public: no detail on errors. */
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly minio: MinioService,
  ) {}

  @Public()
  @Get()
  async check(): Promise<{ status: 'ok'; database: Check; storage: Check }> {
    const [database, storage] = await Promise.all([
      this.run('database', () => this.prisma.$queryRaw`SELECT 1`),
      this.run('storage', async () => {
        if (!(await this.minio.isReady())) throw new Error('bucket missing');
      }),
    ]);
    if (database === 'error' || storage === 'error') {
      throw new ServiceUnavailableException({
        status: 'error',
        database,
        storage,
      });
    }
    return { status: 'ok', database, storage };
  }

  private async run(
    name: string,
    check: () => Promise<unknown>,
  ): Promise<Check> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`timeout after ${CHECK_TIMEOUT_MS} ms`)),
        CHECK_TIMEOUT_MS,
      );
    });
    try {
      await Promise.race([check(), timeout]);
      return 'ok';
    } catch (e) {
      this.logger.warn(`${name} check failed: ${(e as Error).message}`);
      return 'error';
    } finally {
      clearTimeout(timer);
    }
  }
}
