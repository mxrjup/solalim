import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { ChecksRights } from '../auth/public.decorator';
import { PositiveIntPipe } from '../common/positive-int.pipe';
import { Parity } from '../config/parity.guard';
import {
  type DeliveryDto,
  DeliveryListQueryDto,
  type DeliveryPageDto,
  DeliveryCreateDto,
  DeliveryRequestDto,
  DeliveryStateDto,
} from './dto/delivery.dto';
import { DeliveryService } from './delivery.service';
import type { ProductDto } from './dto/product.dto';
import { ProductService } from './product.service';

/** Hidden until the parity release (P00). */
@Parity()
@Controller()
export class DeliveryController {
  constructor(
    private readonly deliveries: DeliveryService,
    private readonly products: ProductService,
  ) {}

  @Get('network/:id/delivery')
  list(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Query() query: DeliveryListQueryDto,
  ): Promise<DeliveryPageDto> {
    return this.deliveries.list(user, id, query);
  }

  @Get('delivery/:id')
  async get(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
  ): Promise<DeliveryDto & { products: ProductDto[] }> {
    const delivery = await this.deliveries.get(user, id);
    return { ...delivery, products: await this.products.list(id) };
  }

  @Post('network/:id/delivery')
  @ChecksRights()
  create(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: DeliveryCreateDto,
  ): Promise<DeliveryDto> {
    return this.deliveries.create(user, id, dto);
  }

  @Post('network/:id/delivery/delete-empty')
  @ChecksRights()
  @HttpCode(200)
  deleteEmpty(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
  ): Promise<{ deleted: number }> {
    return this.deliveries.deleteEmpty(user, id);
  }

  @Put('delivery/:id')
  @ChecksRights()
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: DeliveryRequestDto,
  ): Promise<DeliveryDto> {
    return this.deliveries.update(user, id, dto);
  }

  @Post('delivery/:id/state')
  @HttpCode(200)
  @ChecksRights()
  changeState(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: DeliveryStateDto,
  ): Promise<DeliveryDto> {
    return this.deliveries.changeState(user, id, dto.state);
  }

  @Delete('delivery/:id')
  @ChecksRights()
  @HttpCode(204)
  delete(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
  ): Promise<void> {
    return this.deliveries.delete(user, id);
  }
}
