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
import { MAX_INT, PositiveIntPipe } from '../common/positive-int.pipe';
import { PAGE_SIZE } from '../network/network.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserListQueryDto } from './dto/user-list-query.dto';
import type { CreatedUserDto, UserDto, UserPageDto } from './dto/user.dto';
import { UserService } from './user.service';

/** Every route needs a session (the default) and a national or regional admin (PermissionService). */
@Controller('user')
export class UserController {
  constructor(private readonly users: UserService) {}

  @Get('page/:page')
  list(
    @CurrentUser() caller: AuthUser,
    @Param('page', new PositiveIntPipe(Math.floor(MAX_INT / PAGE_SIZE)))
    page: number,
    @Query() query: UserListQueryDto,
  ): Promise<UserPageDto> {
    return this.users.list(caller, page, query.q);
  }

  @Get(':id')
  get(
    @CurrentUser() caller: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
  ): Promise<UserDto> {
    return this.users.get(caller, id);
  }

  @ChecksRights()
  @Post()
  create(
    @CurrentUser() caller: AuthUser,
    @Body() dto: CreateUserDto,
  ): Promise<CreatedUserDto> {
    return this.users.create(caller, dto);
  }

  @ChecksRights()
  @Put(':id')
  update(
    @CurrentUser() caller: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
    @Body() dto: UpdateUserDto,
  ): Promise<UserDto> {
    return this.users.update(caller, id, dto);
  }

  @ChecksRights()
  @Post(':id/deactivate')
  @HttpCode(200)
  deactivate(
    @CurrentUser() caller: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
  ): Promise<UserDto> {
    return this.users.deactivate(caller, id);
  }

  @ChecksRights()
  @Post(':id/activate')
  @HttpCode(200)
  activate(
    @CurrentUser() caller: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
  ): Promise<UserDto> {
    return this.users.activate(caller, id);
  }

  @ChecksRights()
  @Post(':id/password-reset')
  @HttpCode(200)
  resetPassword(
    @CurrentUser() caller: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
  ) {
    return this.users.resetPassword(caller, id);
  }

  @ChecksRights()
  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentUser() caller: AuthUser,
    @Param('id', PositiveIntPipe) id: number,
  ): Promise<void> {
    await this.users.remove(caller, id);
  }
}
