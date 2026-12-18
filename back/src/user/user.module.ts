import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { noStore } from '../auth/no-store.middleware';
import { JournalModule } from '../journal/journal.module';
import { UserController } from './user.controller';
import { UserService } from './user.service';

@Module({
  imports: [AuthModule, JournalModule],
  controllers: [UserController],
  providers: [UserService],
})
export class UserModule implements NestModule {
  /** Before the guards: answers about accounts are never cached (ADR 0005, section 1). */
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(noStore).forRoutes('user');
  }
}
