import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { JournalModule } from '../journal/journal.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { THROTTLE_OPTIONS } from './login-throttler.guard';
import { noStore } from './no-store.middleware';
import { OriginGuard } from './origin.guard';
import { PermissionService } from './permission.service';
import { PublicThrottlerGuard } from './public-throttler.guard';
import { SessionGuard } from './session.guard';
import { WriteRightsGuard } from './write-rights.guard';

@Module({
  imports: [JournalModule, ThrottlerModule.forRoot(THROTTLE_OPTIONS)],
  controllers: [AuthController],
  providers: [
    AuthService,
    PermissionService,
    // Order matters: the limit of the public reads (before any query), then origin, session and the write rights (ADR 0005, sections 1 and 7).
    { provide: APP_GUARD, useClass: PublicThrottlerGuard },
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: WriteRightsGuard },
  ],
  exports: [PermissionService],
})
export class AuthModule implements NestModule {
  /** Before the guards: a refused request carries the header too. */
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(noStore).forRoutes('auth');
  }
}
