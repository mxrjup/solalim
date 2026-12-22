import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Put,
  Query,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { ChecksRights, Public } from '../auth/public.decorator';
import { Parity } from '../config/parity.guard';
import type { PageDto, PageSummaryDto } from './dto/page.dto';
import { PageRequestDto, PageSearchDto, PageSlugDto } from './dto/page.dto';
import { PageService } from './page.service';

/** Hidden until the parity release (P00). */
@Parity()
@Controller('page')
export class PageController {
  constructor(private readonly pages: PageService) {}

  @Get()
  @Public()
  list(@Query() query: PageSearchDto): Promise<PageSummaryDto[]> {
    return this.pages.list(query.q);
  }

  @Get(':slug')
  @Public()
  get(@Param() { slug }: PageSlugDto): Promise<PageDto> {
    return this.pages.get(slug);
  }

  @Put(':slug')
  @ChecksRights()
  save(
    @CurrentUser() user: AuthUser,
    @Param() { slug }: PageSlugDto,
    @Body() dto: PageRequestDto,
  ): Promise<PageDto> {
    return this.pages.save(user, slug, dto);
  }

  @Delete(':slug')
  @ChecksRights()
  @HttpCode(204)
  delete(
    @CurrentUser() user: AuthUser,
    @Param() { slug }: PageSlugDto,
  ): Promise<void> {
    return this.pages.delete(user, slug);
  }
}
