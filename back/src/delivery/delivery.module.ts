import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MinioModule } from '../minio/minio.module';
import { DeliveryController } from './delivery.controller';
import { InvoiceMailController } from './invoice-mail.controller';
import { InvoiceMailService } from './invoice-mail.service';
import { ProductController } from './product.controller';
import { PurchaseController } from './purchase.controller';
import { PurchaseCrosstabController } from './purchase-crosstab.controller';
import { PurchaseHistoryController } from './purchase-history.controller';
import { PurchaseHistoryService } from './purchase-history.service';
import { PurchaseService } from './purchase.service';
import { DeliveryService } from './delivery.service';
import { FreezeService } from './freeze.service';
import { ProductService } from './product.service';

@Module({
  imports: [AuthModule, MinioModule],
  controllers: [
    DeliveryController,
    InvoiceMailController,
    ProductController,
    PurchaseController,
    PurchaseCrosstabController,
    PurchaseHistoryController,
  ],
  providers: [
    DeliveryService,
    FreezeService,
    InvoiceMailService,
    ProductService,
    PurchaseService,
    PurchaseHistoryService,
  ],
})
export class DeliveryModule {}
