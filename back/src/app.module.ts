import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { CandidacyModule } from './candidacy/candidacy.module';
import { CommunesModule } from './communes/communes.module';
import { validateEnv } from './config/env';
import { DeliveryModule } from './delivery/delivery.module';
import { HealthModule } from './health/health.module';
import { JournalApiModule } from './journal/journal-api.module';
import { MailModule } from './mail/mail.module';
import { MemberModule } from './member/member.module';
import { MessageModule } from './message/message.module';
import { ProducerModule } from './producer/producer.module';
import { NetworkModule } from './network/network.module';
import { PageModule } from './page/page.module';
import { PrismaModule } from './prisma/prisma.module';
import { SubgroupModule } from './subgroup/subgroup.module';
import { UserModule } from './user/user.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
      // The root .env is shared with docker compose and the front.
      envFilePath: join(process.cwd(), '../.env'),
    }),
    PrismaModule,
    MailModule,
    AuthModule,
    NetworkModule,
    SubgroupModule,
    PageModule,
    MemberModule,
    CandidacyModule,
    DeliveryModule,
    MessageModule,
    ProducerModule,
    CommunesModule,
    UserModule,
    JournalApiModule,
    HealthModule,
  ],
})
export class AppModule {}
