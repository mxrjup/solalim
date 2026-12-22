import { Controller, Get, Query } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Parity } from '../config/parity.guard';
import {
  type MyRankDto,
  type PurchaseHistoryDto,
  RankingQueryDto,
  type RankingPageDto,
} from './dto/history.dto';
import { PurchaseHistoryService } from './purchase-history.service';

/** Hidden until the parity release (P00). Reads only: no right to declare. */
@Parity()
@Controller()
export class PurchaseHistoryController {
  constructor(private readonly history: PurchaseHistoryService) {}

  @Get('purchase/history')
  mine(@CurrentUser() user: AuthUser): Promise<PurchaseHistoryDto> {
    return this.history.history(user);
  }

  @Get('ranking/me')
  myRank(@CurrentUser() user: AuthUser): Promise<MyRankDto> {
    return this.history.myRank(user);
  }

  @Get('ranking')
  ranking(
    @CurrentUser() user: AuthUser,
    @Query() query: RankingQueryDto,
  ): Promise<RankingPageDto> {
    return this.history.ranking(user, query);
  }
}
