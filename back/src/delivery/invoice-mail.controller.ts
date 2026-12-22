import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { ChecksRights } from '../auth/public.decorator';
import { PositiveIntPipe } from '../common/positive-int.pipe';
import { Parity } from '../config/parity.guard';
import {
  type InvoiceMailPreviewDto,
  InvoiceMailRequestDto,
} from './dto/invoice-mail.dto';
import { InvoiceMailService } from './invoice-mail.service';

/** G16. Hidden until the parity release (P00). Managers only. */
@Parity()
@Controller('delivery/:id/invoice-mail')
export class InvoiceMailController {
  constructor(private readonly invoiceMail: InvoiceMailService) {}

  @Get()
  preview(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
  ): Promise<InvoiceMailPreviewDto> {
    return this.invoiceMail.preview(user, id);
  }

  /** 202: the e-mails leave after the answer. */
  @Post()
  @ChecksRights()
  @HttpCode(202)
  send(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: InvoiceMailRequestDto,
  ): Promise<{ recipients: number }> {
    return this.invoiceMail.send(user, id, dto);
  }
}
