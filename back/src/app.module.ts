import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './config/env';
import { NetworkModule } from './network/network.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
      // The root .env is shared with docker compose and the front.
      envFilePath: join(process.cwd(), '../.env'),
    }),
    PrismaModule,
    NetworkModule,
  ],
})
export class AppModule {}
