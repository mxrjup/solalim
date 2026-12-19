import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { ChecksRights } from '../auth/public.decorator';
import { PositiveIntPipe } from '../common/positive-int.pipe';
import { Parity } from '../config/parity.guard';
import {
  type MessageDto,
  MessageListQueryDto,
  MessageRequestDto,
  MessageUpdateDto,
} from './dto/message.dto';
import { MessageService } from './message.service';

/** Hidden until the parity release (P00). */
@Parity()
@Controller('message')
export class MessageController {
  constructor(private readonly messages: MessageService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: MessageListQueryDto,
  ): Promise<MessageDto[]> {
    return this.messages.list(user, query.networkId);
  }

  @Post()
  @ChecksRights()
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: MessageRequestDto,
  ): Promise<MessageDto> {
    return this.messages.create(user, dto);
  }

  @Put(':id')
  @ChecksRights()
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: MessageUpdateDto,
  ): Promise<MessageDto> {
    return this.messages.update(user, id, dto);
  }

  @Delete(':id')
  @ChecksRights()
  @HttpCode(204)
  delete(
    @CurrentUser() user: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
  ): Promise<void> {
    return this.messages.delete(user, id);
  }
}
