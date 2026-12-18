import { ExecutionContext, HttpException, Injectable } from '@nestjs/common';
import {
  ThrottlerGuard,
  ThrottlerLimitDetail,
  ThrottlerModuleOptions,
} from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type { AuthRequest } from './auth.types';
import { normalizeEmail } from './password';

const FIFTEEN_MINUTES = 15 * 60 * 1000;

/** The address as typed, normalized before validation: "A@x.fr " and "a@x.fr" share a counter. */
const email = (req: Request) => {
  const value: unknown = (req.body as { email?: unknown } | undefined)?.email;
  return typeof value === 'string' ? normalizeEmail(value) : '';
};

/**
 * Limits of ADR 0005, section 4. Login: 5 tries per IP + address, 30 per IP. Password change:
 * 5 per account. Never per address alone: anyone could lock any account. Memory store: one instance.
 */
export const THROTTLE_OPTIONS: ThrottlerModuleOptions = {
  setHeaders: false,
  throttlers: [
    {
      name: 'ipEmail',
      ttl: FIFTEEN_MINUTES,
      limit: 5,
      getTracker: (req: Request) => `${req.ip}|${email(req)}`,
    },
    { name: 'ip', ttl: FIFTEEN_MINUTES, limit: 30 },
    {
      name: 'account',
      ttl: FIFTEEN_MINUTES,
      limit: 5,
      getTracker: (req: AuthRequest) => String(req.user?.id),
    },
  ],
};

/** 429 in the API's error format, with a plain Retry-After (the library adds the throttler name to it). */
@Injectable()
export class LoginThrottlerGuard extends ThrottlerGuard {
  protected throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    context
      .switchToHttp()
      .getResponse<Response>()
      .setHeader('Retry-After', String(detail.timeToBlockExpire));
    throw new HttpException(
      {
        statusCode: 429,
        error: 'Too Many Requests',
        message: 'Too Many Requests',
      },
      429,
    );
  }
}
