import { Module } from '@nestjs/common';
import { ImagePurgeService } from './image-purge.service';
import { MinioService } from './minio.service';

@Module({
  providers: [MinioService, ImagePurgeService],
  exports: [MinioService, ImagePurgeService],
})
export class MinioModule {}
