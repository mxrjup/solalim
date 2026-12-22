import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MinioModule } from '../minio/minio.module';
import { DeliveryController } from './delivery.controller';
import { ProductController } from './product.controller';
import { DeliveryService } from './delivery.service';
import { FreezeService } from './freeze.service';
import { ProductService } from './product.service';

@Module({
  imports: [AuthModule, MinioModule],
  controllers: [DeliveryController, ProductController],
  providers: [DeliveryService, FreezeService, ProductService],
})
export class DeliveryModule {}
