import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DirectoryController } from './directory.controller';
import { DirectoryService } from './directory.service';
import { MemberController } from './member.controller';
import { MemberService } from './member.service';

@Module({
  imports: [AuthModule],
  controllers: [MemberController, DirectoryController],
  providers: [MemberService, DirectoryService],
  exports: [MemberService],
})
export class MemberModule {}
