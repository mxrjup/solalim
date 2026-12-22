import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { PositiveIntPipe } from '../common/positive-int.pipe';
import { Env } from '../config/env';
import { Parity } from '../config/parity.guard';
import { AuthService } from './auth.service';
import type { AuthMeDto, AuthRequest, AuthUser } from './auth.types';
import { clearCookie, cookieName, readCookie, sessionCookie } from './cookie';
import { CurrentUser } from './current-user.decorator';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { LoginThrottlerGuard } from './login-throttler.guard';
import {
  AllowPasswordChange,
  AllowWhenImpersonating,
  ChecksRights,
  Public,
} from './public.decorator';

@Controller('auth')
export class AuthController {
  private readonly secure: boolean;
  private readonly cookie: string;

  constructor(
    private readonly auth: AuthService,
    config: ConfigService<Env, true>,
  ) {
    this.secure = config.get('COOKIE_SECURE', { infer: true });
    this.cookie = cookieName(this.secure);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  @UseGuards(LoginThrottlerGuard)
  @SkipThrottle({ account: true })
  async login(
    @Body() dto: LoginDto,
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthMeDto> {
    const { token, me } = await this.retryLater(res, () =>
      this.auth.login(
        dto.email,
        dto.password,
        readCookie(req.headers.cookie, this.cookie),
      ),
    );
    res.setHeader('Set-Cookie', sessionCookie(this.cookie, token, this.secure));
    return me;
  }

  /** V4: parity route (P00), 5 tries per IP + address and 30 per IP in 15 minutes, like the login. */
  @Public()
  @Post('register')
  @HttpCode(201)
  @UseGuards(LoginThrottlerGuard)
  // Last decorator = first guard: with the flag off, the answer is 404 and no try is counted.
  @Parity()
  @SkipThrottle({ account: true })
  async register(
    @Body() dto: RegisterDto,
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthMeDto> {
    const { token, me } = await this.retryLater(res, () =>
      this.auth.register(dto, readCookie(req.headers.cookie, this.cookie)),
    );
    res.setHeader('Set-Cookie', sessionCookie(this.cookie, token, this.secure));
    return me;
  }

  /** Works without a session too: the cookie is cleared anyway. */
  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(readCookie(req.headers.cookie, this.cookie));
    res.setHeader('Set-Cookie', clearCookie(this.cookie, this.secure));
  }

  @Get('me')
  @AllowPasswordChange()
  me(@CurrentUser() user: AuthUser): Promise<AuthMeDto> {
    return this.auth.me(user);
  }

  /** Support (ADR 0005, section 9): national admin only, read only, one hour. Hidden until the parity release. */
  @Parity()
  @Post('impersonate/stop')
  @ChecksRights()
  @AllowWhenImpersonating()
  @AllowPasswordChange()
  @HttpCode(200)
  async stopImpersonation(
    @CurrentUser() user: AuthUser,
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthMeDto> {
    const { token, me } = await this.auth.stopImpersonation(
      user,
      req.sessionId!,
    );
    res.setHeader('Set-Cookie', sessionCookie(this.cookie, token, this.secure));
    return me;
  }

  @Parity()
  @Post('impersonate/:userId')
  @ChecksRights()
  @HttpCode(200)
  async impersonate(
    @CurrentUser() admin: AuthUser,
    @Param('userId', PositiveIntPipe) userId: number,
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthMeDto> {
    const { token, me } = await this.auth.impersonate(
      admin,
      req.sessionId!,
      userId,
    );
    res.setHeader('Set-Cookie', sessionCookie(this.cookie, token, this.secure));
    return me;
  }

  @Post('password')
  @AllowPasswordChange()
  @HttpCode(204)
  @UseGuards(LoginThrottlerGuard)
  @SkipThrottle({ ipEmail: true, ip: true })
  async password(
    @CurrentUser() user: AuthUser,
    @Req() req: AuthRequest,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.retryLater(res, () =>
      this.auth.changePassword(
        user,
        req.sessionId!,
        dto.currentPassword,
        dto.newPassword,
      ),
    );
  }

  /** V6: parity route. Always 204, known address or not. Limits of the login (5 per IP + address, 30 per IP). */
  @Public()
  @Post('password/forgot')
  @HttpCode(204)
  @UseGuards(LoginThrottlerGuard)
  @Parity()
  @SkipThrottle({ account: true })
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<void> {
    await this.auth.forgotPassword(dto.email);
  }

  /** V6: parity route. The link is the proof: no session. Same limits (the tracker has no address here: 5 per IP). */
  @Public()
  @Post('password/reset')
  @HttpCode(204)
  @UseGuards(LoginThrottlerGuard)
  @Parity()
  @SkipThrottle({ account: true })
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.retryLater(res, () =>
      this.auth.resetPassword(dto.token, dto.newPassword),
    );
  }

  /** A busy server (503) says when to come back. */
  private async retryLater<T>(
    res: Response,
    run: () => Promise<T>,
  ): Promise<T> {
    try {
      return await run();
    } catch (e) {
      if (e instanceof HttpException && e.getStatus() === 503)
        res.setHeader('Retry-After', '2');
      throw e;
    }
  }
}
