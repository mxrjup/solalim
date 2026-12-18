import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { ChecksRights } from '../auth/public.decorator';
import { MAX_INT, PositiveIntPipe } from '../common/positive-int.pipe';
import { PAGE_SIZE } from '../network/network.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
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
  ): Promise<UserPageDto> {
    return this.users.list(caller, page);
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
}
