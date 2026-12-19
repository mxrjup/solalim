import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { Env } from '../config/env';

const WRITES = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** CSRF defence in depth (ADR 0005, section 2): a write must come from the app's own origin. */
@Injectable()
export class OriginGuard implements CanActivate {
  private readonly origin: string;

  constructor(config: ConfigService<Env, true>) {
    this.origin = config.get('APP_ORIGIN', { infer: true });
  }

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (WRITES.has(req.method) && req.headers.origin !== this.origin) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'Forbidden',
        message: 'Invalid origin',
        code: 'INVALID_ORIGIN',
      });
    }
    return true;
  }
}
