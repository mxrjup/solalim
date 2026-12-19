import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SubgroupController } from './subgroup.controller';
import { SubgroupService } from './subgroup.service';

@Module({
  imports: [AuthModule],
  controllers: [SubgroupController],
  providers: [SubgroupService],
})
export class SubgroupModule {}
