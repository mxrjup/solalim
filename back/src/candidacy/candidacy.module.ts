import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MemberModule } from '../member/member.module';
import { CandidacyController } from './candidacy.controller';
import { CandidacyService } from './candidacy.service';

@Module({
  imports: [AuthModule, MemberModule],
  controllers: [CandidacyController],
  providers: [CandidacyService],
})
export class CandidacyModule {}
