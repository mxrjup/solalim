import {
  Controller,
  Get,
  Header,
  Param,
  Query,
  StreamableFile,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { PositiveIntPipe } from '../common/positive-int.pipe';
import { Parity } from '../config/parity.guard';
import type { CrosstabDto } from './dto/crosstab.dto';
import { DeliveryListQueryDto } from './dto/delivery.dto';
import { PurchaseService } from './purchase.service';
import { crosstabPdf } from './summary-pdf';

/** G12. Hidden until the parity release (P00). Rights: those of the summary of each delivery (ADR 0008, section 12). */
@Parity()
@Controller('network/:id/crosstab')
export class PurchaseCrosstabController {
  constructor(private readonly purchases: PurchaseService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  crosstab(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Query() query: DeliveryListQueryDto,
  ): Promise<CrosstabDto> {
    return this.purchases.crosstab(user, id, query);
  }

  @Get('pdf')
  @Header('Cache-Control', 'no-store')
  async pdf(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Query() query: DeliveryListQueryDto,
  ): Promise<StreamableFile> {
    const data = await this.purchases.crosstab(user, id, query);
    const pdf = await crosstabPdf(`Réseau ${id}`, data);
    // After the file is built: a failure leaves no « downloaded » line.
    await this.purchases.logExport(
      user,
      { type: 'Network', id },
      'crosstab.pdf',
    );
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="reseau-${id}-tableau-croise.pdf"`,
    });
  }
}
