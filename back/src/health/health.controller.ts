import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { MinioService } from '../minio/minio.service';
import { PrismaService } from '../prisma/prisma.service';

type Check = 'ok' | 'error';

/** Health check for Docker, the deploy script and monitoring. Public: no detail on errors. */
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly minio: MinioService,
  ) {}

  @Get()
  async check(): Promise<{ status: 'ok'; database: Check; storage: Check }> {
    const [database, storage] = await Promise.all([
      this.prisma.$queryRaw`SELECT 1`.then(ok, error),
      this.minio.isReady().then((ready) => (ready ? 'ok' : 'error'), error),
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
}

const ok = (): Check => 'ok';
const error = (): Check => 'error';
