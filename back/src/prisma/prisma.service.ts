import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client';
import { databaseUrl } from '../config/database-url';
import { Env } from '../config/env';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService<Env, true>) {
    const get = <K extends keyof Env>(key: K) =>
      config.get(key, { infer: true });
    super({
      adapter: new PrismaPg({
        connectionString: databaseUrl({
          POSTGRES_USER: get('POSTGRES_USER'),
          POSTGRES_PASSWORD: get('POSTGRES_PASSWORD'),
          POSTGRES_HOST: get('POSTGRES_HOST'),
          POSTGRES_PORT: get('POSTGRES_PORT'),
          POSTGRES_NAME: get('POSTGRES_NAME'),
        }),
      }),
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
