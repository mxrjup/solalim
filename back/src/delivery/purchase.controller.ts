import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { ChecksRights } from '../auth/public.decorator';
import { PositiveIntPipe } from '../common/positive-int.pipe';
import { Parity } from '../config/parity.guard';
import {
  type MyPurchaseDto,
  PurchaseGridQueryDto,
  type PurchaseGridDto,
  PurchaseRequestDto,
} from './dto/purchase.dto';
import type { PurchaseSummaryDto } from './dto/summary.dto';
import { PurchaseService } from './purchase.service';

/** Hidden until the parity release (P00). Rights: ADR 0008, sections 4 and 8. */
@Parity()
@Controller('delivery/:id/purchase')
export class PurchaseController {
  constructor(private readonly purchases: PurchaseService) {}

  @Get('me')
  mine(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
  ): Promise<MyPurchaseDto[]> {
    return this.purchases.mine(user, id);
  }

  @Put('me')
  @ChecksRights()
  saveMine(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: PurchaseRequestDto,
  ): Promise<MyPurchaseDto[]> {
    return this.purchases.saveMine(user, id, dto);
  }

  @Get('summary')
  summary(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Query() query: PurchaseGridQueryDto,
  ): Promise<PurchaseSummaryDto> {
    return this.purchases.summary(user, id, query);
  }

  @Get()
  grid(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Query() query: PurchaseGridQueryDto,
  ): Promise<PurchaseGridDto> {
    return this.purchases.grid(user, id, query);
  }

  @Put(':userId')
  @ChecksRights()
  saveFor(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Param('userId', PositiveIntPipe) userId: number,
    @Body() dto: PurchaseRequestDto,
  ): Promise<MyPurchaseDto[]> {
    return this.purchases.saveFor(user, id, userId, dto);
  }
}
