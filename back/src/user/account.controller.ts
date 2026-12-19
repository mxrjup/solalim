import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import type { AuthUser } from '../auth/auth.types';
import { clearCookie, cookieName } from '../auth/cookie';
import { CurrentUser } from '../auth/current-user.decorator';
import { ChecksRights } from '../auth/public.decorator';
import { Env } from '../config/env';
import { Parity } from '../config/parity.guard';
import { AccountService } from './account.service';
import { AccountDto, UpdateAccountDto } from './dto/account.dto';

/** "My account" (inventory C11, C13; C12 is POST /auth/password). A session is enough: the service touches only the caller. */
@Parity()
@Controller('account')
export class AccountController {
  private readonly secure: boolean;

  constructor(
    private readonly account: AccountService,
    config: ConfigService<Env, true>,
  ) {
    this.secure = config.get('COOKIE_SECURE', { infer: true });
  }

  @Get()
  get(@CurrentUser() caller: AuthUser): Promise<AccountDto> {
    return this.account.get(caller);
  }

  @ChecksRights()
  @Patch()
  update(
    @CurrentUser() caller: AuthUser,
    @Body() dto: UpdateAccountDto,
  ): Promise<AccountDto> {
    return this.account.update(caller, dto);
  }

  @ChecksRights()
  @Post('leave')
  @HttpCode(204)
  async leave(
    @CurrentUser() caller: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.account.leave(caller);
    res.setHeader(
      'Set-Cookie',
      clearCookie(cookieName(this.secure), this.secure),
    );
  }
}
