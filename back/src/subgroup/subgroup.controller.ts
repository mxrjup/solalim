import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { ChecksRights } from '../auth/public.decorator';
import { PositiveIntPipe } from '../common/positive-int.pipe';
import { Parity } from '../config/parity.guard';
import type { SubgroupDto } from './dto/subgroup.dto';
import { SubgroupRequestDto } from './dto/subgroup.dto';
import { SubgroupService } from './subgroup.service';

/** Hidden until the parity release (P00). */
@Parity()
@Controller()
export class SubgroupController {
  constructor(private readonly subgroups: SubgroupService) {}

  @Get('network/:id/subgroup')
  list(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
  ): Promise<SubgroupDto[]> {
    return this.subgroups.list(user, id);
  }

  @Post('network/:id/subgroup')
  @ChecksRights()
  create(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: SubgroupRequestDto,
  ): Promise<SubgroupDto> {
    return this.subgroups.create(user, id, dto);
  }

  @Put('subgroup/:id')
  @ChecksRights()
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: SubgroupRequestDto,
  ): Promise<SubgroupDto> {
    return this.subgroups.update(user, id, dto);
  }

  @Delete('subgroup/:id')
  @ChecksRights()
  @HttpCode(204)
  delete(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
  ): Promise<void> {
    return this.subgroups.delete(user, id);
  }
}
