import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { ChecksRights } from '../auth/public.decorator';
import { PositiveIntPipe } from '../common/positive-int.pipe';
import { Parity } from '../config/parity.guard';
import { MemberDto, MemberRequestDto } from './dto/member.dto';
import { MemberService } from './member.service';

/** Hidden until the parity release (P00). */
@Parity()
@Controller('network/:id/member')
export class MemberController {
  constructor(private readonly members: MemberService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
  ): Promise<MemberDto[]> {
    return this.members.list(user, id);
  }

  @Put(':userId')
  @ChecksRights()
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Param('userId', PositiveIntPipe) userId: number,
    @Body() dto: MemberRequestDto,
  ): Promise<MemberDto> {
    return this.members.update(user, id, userId, dto);
  }
}
