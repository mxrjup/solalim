import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  ParseFilePipe,
  Post,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { ChecksRights } from '../auth/public.decorator';
import { PositiveIntPipe } from '../common/positive-int.pipe';
import { Parity } from '../config/parity.guard';
import { ImageTypeValidator } from '../minio/image-type';
import { MAX_IMAGE_BYTES } from '../network/network.controller';
import {
  type ProductDto,
  ProductImportDto,
  ProductOrderDto,
  ProductRequestDto,
} from './dto/product.dto';
import { ProductService } from './product.service';

// multer rejects bigger files with 413 before they are fully buffered in memory.
const imageUpload = FileInterceptor('image', {
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
});

/** Hidden until the parity release (P00). Rights: those of the delivery (ADR 0008, section 8). */
@Parity()
@Controller()
export class ProductController {
  constructor(private readonly products: ProductService) {}

  @Post('delivery/:id/product')
  @ChecksRights()
  create(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: ProductRequestDto,
  ): Promise<ProductDto> {
    return this.products.create(user, id, dto);
  }

  @Post('delivery/:id/product/order')
  @HttpCode(200)
  @ChecksRights()
  order(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: ProductOrderDto,
  ): Promise<ProductDto[]> {
    return this.products.order(user, id, dto);
  }

  @Post('delivery/:id/product/import')
  @ChecksRights()
  import(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: ProductImportDto,
  ): Promise<ProductDto[]> {
    return this.products.import(user, id, dto);
  }

  @Put('product/:id')
  @ChecksRights()
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: ProductRequestDto,
  ): Promise<ProductDto> {
    return this.products.update(user, id, dto);
  }

  @Delete('product/:id')
  @ChecksRights()
  @HttpCode(204)
  delete(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
  ): Promise<void> {
    return this.products.delete(user, id);
  }

  @Post('product/:id/image')
  @HttpCode(200)
  @ChecksRights()
  @UseInterceptors(imageUpload)
  setImage(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @UploadedFile(new ParseFilePipe({ validators: [new ImageTypeValidator()] }))
    file: Express.Multer.File,
  ): Promise<ProductDto> {
    return this.products.setImage(user, id, file);
  }
}
