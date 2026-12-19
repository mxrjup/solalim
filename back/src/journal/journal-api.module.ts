import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { noStore } from '../auth/no-store.middleware';
import { JournalController } from './journal.controller';
import { JournalReadService } from './journal-read.service';

/** Apart from JournalModule: AuthModule imports JournalModule, and this one needs AuthModule. */
@Module({
  imports: [AuthModule],
  controllers: [JournalController],
  providers: [JournalReadService],
})
export class JournalApiModule implements NestModule {
  /** The log names accounts: never cached (ADR 0005, section 1). */
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(noStore).forRoutes('journal');
  }
}
