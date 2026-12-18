import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MinioModule } from '../minio/minio.module';
import { NetworkController } from './network.controller';
import { NetworkService } from './network.service';

@Module({
  imports: [AuthModule, MinioModule],
  controllers: [NetworkController],
  providers: [NetworkService],
})
export class NetworkModule {}
