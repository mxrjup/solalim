import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Env } from '../config/env';
import { AuthService } from './auth.service';
import { AuthRequest } from './auth.types';
import { cookieName, readCookie } from './cookie';
import {
  ALLOW_PASSWORD_CHANGE,
  ALLOW_WHEN_IMPERSONATING,
  IS_PUBLIC,
} from './public.decorator';

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Global guard (ADR 0005, section 1). It reads the session of every request; a route that
 * is not `@Public()` needs one. On a public route a bad cookie is just a visitor.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  private readonly cookie: string;

  constructor(
    config: ConfigService<Env, true>,
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {
    this.cookie = cookieName(config.get('COOKIE_SECURE', { infer: true }));
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthRequest>();
    const targets = [context.getHandler(), context.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(
      IS_PUBLIC,
      targets,
    );
    const token = readCookie(req.headers.cookie, this.cookie);
    const found = token ? await this.auth.authenticate(token) : null;

    if (isPublic) {
      // An account that must change its password is a visitor here.
      if (found && !found.user.mustChangePassword) {
        req.user = found.user;
        req.sessionId = found.sessionId;
      }
      return true;
    }
    if (!found) throw new UnauthorizedException();
    if (
      found.user.mustChangePassword &&
      !this.reflector.getAllAndOverride<boolean>(ALLOW_PASSWORD_CHANGE, targets)
    ) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        message: 'Password change required',
        code: 'PASSWORD_CHANGE_REQUIRED',
      });
    }
    // A support session only reads: nothing written under the name of the account (ADR 0005, section 9).
    if (
      found.user.impersonatedBy &&
      !READ_METHODS.has(req.method) &&
      !this.reflector.getAllAndOverride<boolean>(
        ALLOW_WHEN_IMPERSONATING,
        targets,
      )
    ) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        message: 'Read only during a support session',
        code: 'IMPERSONATION_READ_ONLY',
      });
    }
    req.user = found.user;
    req.sessionId = found.sessionId;
    return true;
  }
}
