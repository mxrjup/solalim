import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import {
  ALLOW_PASSWORD_CHANGE,
  ALLOW_WHEN_IMPERSONATING,
  CHECKS_RIGHTS,
  IS_PUBLIC,
} from './public.decorator';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Global guard, after the session guard (ADR 0005, section 7). A write route must say how it is
 * protected: `@Public()`, `@AllowPasswordChange()` (own account) or `@ChecksRights()` (the service
 * calls PermissionService). A new write route that says nothing answers 403 until someone decides.
 */
@Injectable()
export class WriteRightsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const { method } = context.switchToHttp().getRequest<Request>();
    if (!WRITE_METHODS.has(method)) return true;
    const targets = [context.getHandler(), context.getClass()];
    const marked = [
      IS_PUBLIC,
      ALLOW_PASSWORD_CHANGE,
      CHECKS_RIGHTS,
      ALLOW_WHEN_IMPERSONATING,
    ].some((key) => this.reflector.getAllAndOverride<boolean>(key, targets));
    if (!marked)
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        message: 'Forbidden',
        code: 'FORBIDDEN',
      });
    return true;
  }
}
