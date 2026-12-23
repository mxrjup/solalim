import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Put,
  Query,
  StreamableFile,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { ChecksRights } from '../auth/public.decorator';
import { PositiveIntPipe } from '../common/positive-int.pipe';
import { Parity } from '../config/parity.guard';
import {
  type MyPurchaseDto,
  ExportQueryDto,
  PurchaseGridQueryDto,
  type PurchaseGridDto,
  PurchaseRequestDto,
} from './dto/purchase.dto';
import type { PurchaseSummaryDto } from './dto/summary.dto';
import { PurchaseService } from './purchase.service';
import { cardsPdf, summaryPdf } from './summary-pdf';
import { summaryXlsx } from './summary-xlsx';

/** A download. Personal data: never kept in a cache. */
const file = (data: Uint8Array, type: string, id: number, what: string) =>
  new StreamableFile(data, {
    type,
    disposition: `attachment; filename="commande-${id}-${what}"`,
  });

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

  /** G11: the same totals as `summary`, as an Excel file. */
  @Get('summary.xlsx')
  @Header('Cache-Control', 'no-store')
  async summaryXlsx(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Query() query: ExportQueryDto,
  ): Promise<StreamableFile> {
    const { name, summary, partial } = await this.purchases.summaryExport(
      user,
      id,
      query,
    );
    const data = summaryXlsx(name, summary, query.empty);
    // After the file is built: a failure leaves no « downloaded » line.
    await this.purchases.logExport(
      user,
      { type: 'Delivery', id },
      'summary.xlsx',
    );
    return file(
      data,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      id,
      `recapitulatif${partial ? '-extrait' : ''}.xlsx`,
    );
  }

  /** G11: the same totals, as a PDF table. */
  @Get('summary.pdf')
  @Header('Cache-Control', 'no-store')
  async summaryPdf(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Query() query: ExportQueryDto,
  ): Promise<StreamableFile> {
    const { name, summary, partial } = await this.purchases.summaryExport(
      user,
      id,
      query,
    );
    const data = await summaryPdf(name, summary, query.empty);
    await this.purchases.logExport(
      user,
      { type: 'Delivery', id },
      'summary.pdf',
    );
    return file(
      data,
      'application/pdf',
      id,
      `recapitulatif${partial ? '-extrait' : ''}.pdf`,
    );
  }

  /** G11: one card per buyer, to print. */
  @Get('cards.pdf')
  @Header('Cache-Control', 'no-store')
  async cardsPdf(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Query() query: ExportQueryDto,
  ): Promise<StreamableFile> {
    const { name, summary, partial } = await this.purchases.summaryExport(
      user,
      id,
      query,
    );
    const data = await cardsPdf(name, summary, query.empty);
    await this.purchases.logExport(user, { type: 'Delivery', id }, 'cards.pdf');
    return file(
      data,
      'application/pdf',
      id,
      `cartes${partial ? '-extrait' : ''}.pdf`,
    );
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
