import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { JournalModule } from '../journal/journal.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { THROTTLE_OPTIONS } from './login-throttler.guard';
import { noStore } from './no-store.middleware';
import { OriginGuard } from './origin.guard';
import { SessionGuard } from './session.guard';

@Module({
  imports: [JournalModule, ThrottlerModule.forRoot(THROTTLE_OPTIONS)],
  controllers: [AuthController],
  providers: [
    AuthService,
    // Order matters: origin first, then session (ADR 0005, section 1).
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
})
export class AuthModule implements NestModule {
  /** Before the guards: a refused request carries the header too. */
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(noStore).forRoutes('auth');
  }
}
