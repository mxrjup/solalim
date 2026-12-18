import { Module } from '@nestjs/common';
import { MinioModule } from '../minio/minio.module';
import { HealthController } from './health.controller';

@Module({
  imports: [MinioModule],
  controllers: [HealthController],
})
export class HealthModule {}
