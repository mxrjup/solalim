import { Module } from '@nestjs/common';
import { MinioModule } from '../minio/minio.module';
import { NetworkController } from './network.controller';
import { NetworkService } from './network.service';

@Module({
  imports: [MinioModule],
  controllers: [NetworkController],
  providers: [NetworkService],
})
export class NetworkModule {}
