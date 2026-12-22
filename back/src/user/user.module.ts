import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { noStore } from '../auth/no-store.middleware';
import { MinioModule } from '../minio/minio.module';
import { AccountController } from './account.controller';
import { AccountService } from './account.service';
import { UserController } from './user.controller';
import { UserService } from './user.service';

@Module({
  imports: [AuthModule, MinioModule],
  controllers: [UserController, AccountController],
  providers: [UserService, AccountService],
})
export class UserModule implements NestModule {
  /** Before the guards: answers about accounts are never cached (ADR 0005, section 1). */
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(noStore).forRoutes('user', 'account');
  }
}
