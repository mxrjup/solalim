import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import type { DeliveryState } from '../../../generated/prisma/client';
import { MAX_INT } from '../../common/positive-int.pipe';

/** Query of GET /ranking. */
export class RankingQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_INT)
  page?: number;
}

export interface HistoryItemDto {
  productId: number;
  name: string;
  unit: string;
  priceCents: number;
  /** « 2.500 »: text, 3 digits. */
  quantity: string;
  /** `quantity × priceCents`, rounded to the cent. */
  totalCents: number;
}

export interface HistoryDeliveryDto {
  id: number;
  name: string;
  state: DeliveryState;
  distributionDate: string | null;
  items: HistoryItemDto[];
  totalCents: number;
}

export interface HistoryNetworkDto {
  id: number;
  name: string;
  deliveries: HistoryDeliveryDto[];
  totalCents: number;
}

/** C9: all the purchases of the caller, by network then by delivery, with totals. */
export interface PurchaseHistoryDto {
  networks: HistoryNetworkDto[];
  totalCents: number;
}

/** C10: the rank of the caller. `null` and 0 when nothing is counted yet. */
export interface MyRankDto {
  rank: number | null;
  totalCents: number;
}

export interface RankingEntryDto {
  rank: number;
  userId: number;
  firstName: string;
  lastName: string;
  totalCents: number;
}

/** A8: every buyer with a total, best first (national admin only). */
export interface RankingPageDto {
  items: RankingEntryDto[];
  total: number;
  pageSize: number;
}
