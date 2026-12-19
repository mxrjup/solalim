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
import { CandidacyService } from './candidacy.service';
import {
  AnswerDto,
  CandidacyStatusDto,
  PendingCandidacyDto,
  ValidationDto,
} from './dto/candidacy.dto';

/** Hidden until the parity release (P00). Own-account routes only need a session; managers are checked by the service. */
@Parity()
@Controller()
export class CandidacyController {
  constructor(private readonly candidacies: CandidacyService) {}

  @Post('network/:id/candidacy')
  @ChecksRights()
  @HttpCode(200)
  apply(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
  ): Promise<CandidacyStatusDto> {
    return this.candidacies.apply(user, id);
  }

  @Delete('network/:id/candidacy')
  @ChecksRights()
  @HttpCode(204)
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
  ): Promise<void> {
    return this.candidacies.cancel(user, id);
  }

  @Post('network/:id/leave')
  @ChecksRights()
  @HttpCode(204)
  leave(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
  ): Promise<void> {
    return this.candidacies.leave(user, id);
  }

  @Get('candidacy')
  pending(@CurrentUser() user: AuthUser): Promise<PendingCandidacyDto[]> {
    return this.candidacies.pending(user);
  }

  @Put('network/:id/candidacy/:userId')
  @ChecksRights()
  @HttpCode(204)
  answer(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Param('userId', PositiveIntPipe) userId: number,
    @Body() dto: AnswerDto,
  ): Promise<void> {
    return this.candidacies.answer(user, id, userId, dto.accept);
  }

  @Put('network/:id/validation')
  @ChecksRights()
  @HttpCode(204)
  setValidation(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: ValidationDto,
  ): Promise<void> {
    return this.candidacies.setValidation(user, id, dto.autoValidate);
  }
}
